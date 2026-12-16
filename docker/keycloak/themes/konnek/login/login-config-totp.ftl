<#import "template.ftl" as layout>
<#-- The "set up an authenticator" warning repeats the title, so only errors are shown above the card -->
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('totp','userLabel') && !(message?? && message.type == 'warning'); section>
    <#if section = "form">
        <div class="konnek-card-header">
            <div class="konnek-card-title">${msg("totpSetupTitle","Set up two-factor authentication")}</div>
            <div class="konnek-card-subtitle">${msg("totpSetupSubtitle","Your account needs a second sign-in step. It takes about a minute.")}</div>
        </div>

        <ol class="kn-steps">
            <li class="kn-step">
                <span class="kn-step-number" aria-hidden="true">1</span>
                <div class="kn-step-body">
                    <p class="kn-step-title">${msg("totpSetupStepInstall","Install an authenticator app on your phone")}</p>
                    <ul class="kn-app-list">
                        <#list totp.supportedApplications as app>
                            <li class="kn-app">${msg(app)}</li>
                        </#list>
                    </ul>
                </div>
            </li>

            <#if mode?? && mode = "manual">
                <li class="kn-step">
                    <span class="kn-step-number" aria-hidden="true">2</span>
                    <div class="kn-step-body">
                        <p class="kn-step-title">${msg("totpSetupStepKey","Add an account in the app and enter this key")}</p>
                        <div class="kn-secret" id="kc-totp-secret-key">${totp.totpSecretEncoded}</div>
                        <dl class="kn-totp-policy">
                            <div><dt>${msg("loginTotpType")}</dt><dd>${msg("loginTotp." + totp.policy.type)}</dd></div>
                            <div><dt>${msg("loginTotpAlgorithm")}</dt><dd>${totp.policy.getAlgorithmKey()}</dd></div>
                            <div><dt>${msg("loginTotpDigits")}</dt><dd>${totp.policy.digits}</dd></div>
                            <#if totp.policy.type = "totp">
                                <div><dt>${msg("loginTotpInterval")}</dt><dd>${totp.policy.period}s</dd></div>
                            <#elseif totp.policy.type = "hotp">
                                <div><dt>${msg("loginTotpCounter")}</dt><dd>${totp.policy.initialCounter}</dd></div>
                            </#if>
                        </dl>
                        <a href="${totp.qrUrl}" id="mode-barcode" class="kn-step-link">${msg("totpSetupScanInstead","Scan a QR code instead")}</a>
                    </div>
                </li>
            <#else>
                <li class="kn-step">
                    <span class="kn-step-number" aria-hidden="true">2</span>
                    <div class="kn-step-body">
                        <p class="kn-step-title">${msg("totpSetupStepScan","Scan this QR code with the app")}</p>
                        <div class="kn-qr">
                            <img id="kc-totp-secret-qr-code" src="data:image/png;base64, ${totp.totpSecretQrCode}"
                                 alt="${msg("totpSetupQrAlt","QR code for your authenticator app")}" width="168" height="168">
                        </div>
                        <a href="${totp.manualUrl}" id="mode-manual" class="kn-step-link">${msg("totpSetupEnterKey","Can't scan it? Enter a key instead")}</a>
                    </div>
                </li>
            </#if>

            <li class="kn-step">
                <span class="kn-step-number" aria-hidden="true">3</span>
                <div class="kn-step-body">
                    <p class="kn-step-title">${msg("totpSetupStepCode","Enter the 6-digit code the app shows")}</p>
                </div>
            </li>
        </ol>

        <form action="${url.loginAction}" id="kc-totp-settings-form" method="post">
            <div class="konnek-form-group">
                <label for="totp" class="konnek-label">${msg("authenticatorCode")}</label>
                <input type="text" id="totp" name="totp" autocomplete="one-time-code" inputmode="numeric" dir="ltr"
                       class="konnek-otp-input<#if messagesPerField.existsError('totp')> is-invalid</#if>"
                       placeholder="000000" autofocus
                       aria-invalid="<#if messagesPerField.existsError('totp')>true<#else>false</#if>" />
                <#if messagesPerField.existsError('totp')>
                    <div id="input-error-otp-code" class="konnek-field-error" aria-live="polite">${kcSanitize(messagesPerField.get('totp'))?no_esc}</div>
                </#if>
                <input type="hidden" id="totpSecret" name="totpSecret" value="${totp.totpSecret}" />
                <#if mode??><input type="hidden" id="mode" name="mode" value="${mode}"/></#if>
            </div>

            <div class="konnek-form-group">
                <label for="userLabel" class="konnek-label">
                    ${msg("loginTotpDeviceName")}
                    <#if totp.otpCredentials?size gte 1><span class="kn-required">*</span><#else><span class="kn-optional">${msg("totpSetupOptional","(optional)")}</span></#if>
                </label>
                <input type="text" id="userLabel" name="userLabel" autocomplete="off" dir="ltr"
                       class="konnek-input<#if messagesPerField.existsError('userLabel')> is-invalid</#if>"
                       placeholder="${msg("totpSetupDevicePlaceholder","e.g. My phone")}"
                       aria-invalid="<#if messagesPerField.existsError('userLabel')>true<#else>false</#if>" />
                <#if messagesPerField.existsError('userLabel')>
                    <div id="input-error-otp-label" class="konnek-field-error" aria-live="polite">${kcSanitize(messagesPerField.get('userLabel'))?no_esc}</div>
                </#if>
            </div>

            <div class="konnek-checkbox-group">
                <input type="checkbox" id="logout-sessions" name="logout-sessions" value="on" />
                <label for="logout-sessions">${msg("logoutOtherSessions")}</label>
            </div>

            <button type="submit" class="konnek-btn-primary" id="saveTOTPBtn">${msg("totpSetupSubmit","Turn on two-factor authentication")}</button>

            <#if isAppInitiatedAction??>
                <div class="konnek-forgot-link">
                    <button type="submit" class="konnek-link konnek-link-button" id="cancelTOTPBtn" name="cancel-aia" value="true" formnovalidate>${msg("doCancel")}</button>
                </div>
            </#if>
        </form>
    </#if>
</@layout.registrationLayout>
