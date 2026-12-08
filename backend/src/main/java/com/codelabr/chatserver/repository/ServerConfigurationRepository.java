package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.ServerConfiguration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ServerConfigurationRepository extends JpaRepository<ServerConfiguration, Long> {

    // Get the singleton configuration (always returns ID 1)
    Optional<ServerConfiguration> findFirstByOrderByIdAsc();
}
