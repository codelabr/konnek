package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class PresenceSweepQueryRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private UserRepository userRepository;

    @Test
    void pagesThroughUsersThatAreNotOfflineInIdOrder() {
        long online = insertUser("sweep-online");
        long offline = insertUser("sweep-offline");
        long away = insertUser("sweep-away");
        long online2 = insertUser("sweep-online2");
        jdbc.update("UPDATE users SET status = 'ONLINE' WHERE id IN (?, ?)", online, online2);
        jdbc.update("UPDATE users SET status = 'AWAY' WHERE id = ?", away);

        List<Long> first = userRepository.findIdsWithStatusNotAfter(User.UserStatus.OFFLINE, online - 1,
                PageRequest.of(0, 2));
        List<Long> second = userRepository.findIdsWithStatusNotAfter(User.UserStatus.OFFLINE, first.get(1),
                PageRequest.of(0, 2));

        assertThat(first).containsExactly(online, away);
        assertThat(second).containsExactly(online2);
        assertThat(first).doesNotContain(offline);
    }
}
