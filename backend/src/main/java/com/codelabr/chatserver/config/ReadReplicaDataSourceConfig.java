package com.codelabr.chatserver.config;

import com.zaxxer.hikari.HikariDataSource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.flyway.autoconfigure.FlywayDataSource;
import org.springframework.boot.jdbc.autoconfigure.DataSourceProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import javax.sql.DataSource;

/**
 * Optional MySQL read replica: active only when {@code app.datasource.replica.url} (DB_REPLICA_URL) is set.
 * Writes and Flyway migrations always use the primary; read-only transactions use the replica.
 */
@Slf4j
@Configuration
@ConditionalOnExpression("!'${app.datasource.replica.url:}'.isBlank()")
public class ReadReplicaDataSourceConfig {

    @Bean
    @FlywayDataSource
    @ConfigurationProperties("spring.datasource.hikari")
    public HikariDataSource primaryDataSource(DataSourceProperties properties) {
        HikariDataSource dataSource = properties.initializeDataSourceBuilder().type(HikariDataSource.class).build();
        dataSource.setPoolName("primary");
        return dataSource;
    }

    @Bean
    @ConfigurationProperties("spring.datasource.hikari")
    public HikariDataSource replicaDataSource(DataSourceProperties properties,
                                              @Value("${app.datasource.replica.url}") String url,
                                              @Value("${app.datasource.replica.username:}") String username,
                                              @Value("${app.datasource.replica.password:}") String password) {
        HikariDataSource dataSource = properties.initializeDataSourceBuilder().type(HikariDataSource.class)
                .url(url)
                .username(username.isBlank() ? properties.getUsername() : username)
                .password(password.isBlank() ? properties.getPassword() : password)
                .build();
        dataSource.setPoolName("replica");
        dataSource.setReadOnly(true);
        return dataSource;
    }

    @Bean
    @Primary
    public DataSource dataSource(@Qualifier("primaryDataSource") DataSource primary,
                                 @Qualifier("replicaDataSource") DataSource replica) {
        log.info("[DB] Read-only transactions are routed to the read replica");
        return ReadWriteRoutingDataSource.create(primary, replica);
    }
}
