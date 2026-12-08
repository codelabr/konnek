package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.SipConfiguration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface SipConfigurationRepository extends JpaRepository<SipConfiguration, Long> {

    /**
     * Find the active SIP configuration
     */
    Optional<SipConfiguration> findByActiveTrue();

    /**
     * Check if there's an active configuration
     */
    @Query("SELECT COUNT(c) > 0 FROM SipConfiguration c WHERE c.active = true")
    boolean hasActiveConfiguration();
}
