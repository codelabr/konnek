package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Call;
import com.codelabr.chatserver.domain.User;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import io.livekit.server.WebhookReceiver;
import livekit.LivekitWebhook;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Pins what Konnek relies on from the LiveKit server SDK (access tokens and webhook verification), so an SDK
 * upgrade that changes token claims, TTL units or signature checks fails here instead of in a live call.
 */
class LiveKitSdkContractTest {

    private static final String API_KEY = "test-key";
    private static final String API_SECRET = "test-secret-at-least-32-bytes-long-0123456789";

    @Test
    void callTokenCarriesIdentityGrantsAndA24HourLifetime() throws Exception {
        LiveKitService service = new LiveKitService();
        ReflectionTestUtils.setField(service, "apiKey", API_KEY);
        ReflectionTestUtils.setField(service, "apiSecret", API_SECRET);
        User user = User.builder().displayName("Alice").avatarUrl("https://a/x.png").build();
        user.setId(7L);

        String token = service.generateCallToken("call-1-123", user, Call.CallType.AUDIO, false, true);

        SignedJWT jwt = SignedJWT.parse(token);
        assertThat(jwt.verify(new MACVerifier(API_SECRET.getBytes(StandardCharsets.UTF_8)))).isTrue();
        JWTClaimsSet claims = jwt.getJWTClaimsSet();
        assertThat(claims.getIssuer()).isEqualTo(API_KEY);
        assertThat(claims.getSubject()).isEqualTo("7");
        assertThat(claims.getStringClaim("name")).isEqualTo("Alice");
        assertThat(claims.getStringClaim("metadata")).isEqualTo("{\"avatarUrl\":\"https://a/x.png\"}");
        // setTtl takes milliseconds: a seconds/millis mix-up gives a token that expires in ~86 s
        assertThat(Duration.between(Instant.now(), claims.getExpirationTime().toInstant()))
                .isCloseTo(Duration.ofHours(24), Duration.ofMinutes(1));

        Map<String, Object> video = claims.getJSONObjectClaim("video");
        assertThat(video).containsEntry("roomJoin", true)
                .containsEntry("room", "call-1-123")
                .containsEntry("canPublish", true)
                .containsEntry("canSubscribe", true)
                .containsEntry("canPublishData", true);
    }

    @Test
    void webhookReceiverAcceptsSignedEventAndRejectsTamperedBody() throws Exception {
        WebhookReceiver receiver = new WebhookReceiver(API_KEY, API_SECRET);
        String body = "{\"event\":\"participant_joined\",\"room\":{\"name\":\"call-1-123\"},"
                + "\"participant\":{\"identity\":\"7\"}}";
        String auth = signWebhook(body);

        LivekitWebhook.WebhookEvent event = receiver.receive(body, auth);

        assertThat(event.getEvent()).isEqualTo("participant_joined");
        assertThat(event.getRoom().getName()).isEqualTo("call-1-123");
        assertThat(event.getParticipant().getIdentity()).isEqualTo("7");
        assertThatThrownBy(() -> receiver.receive(body.replace("call-1-123", "call-9-999"), auth))
                .isInstanceOf(Exception.class);
    }

    /** What the LiveKit server sends: a JWT from the API key whose sha256 claim is the body's SHA-256. */
    private static String signWebhook(String body) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8));
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(API_KEY)
                .notBeforeTime(Date.from(Instant.now().minusSeconds(5)))
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("sha256", Base64.getEncoder().encodeToString(digest))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(new MACSigner(API_SECRET.getBytes(StandardCharsets.UTF_8)));
        return jwt.serialize();
    }
}
