package com.codelabr.chatserver.config;

import org.springframework.jdbc.datasource.LazyConnectionDataSourceProxy;
import org.springframework.jdbc.datasource.lookup.AbstractRoutingDataSource;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import javax.sql.DataSource;
import java.sql.Connection;
import java.util.Map;

/**
 * Sends read-only transactions ({@code @Transactional(readOnly = true)}) to the replica and everything else to
 * the primary. Wrapped in a {@link LazyConnectionDataSourceProxy} so the connection is only fetched after the
 * transaction's read-only flag is known.
 *
 * Replica lag means a read-only transaction may not see a write committed a moment ago; flows that must read
 * their own writes have to stay in a read-write transaction.
 */
public final class ReadWriteRoutingDataSource extends AbstractRoutingDataSource {

    static final String PRIMARY = "primary";
    static final String REPLICA = "replica";

    private ReadWriteRoutingDataSource() {
    }

    public static DataSource create(DataSource primary, DataSource replica) {
        ReadWriteRoutingDataSource routing = new ReadWriteRoutingDataSource();
        routing.setTargetDataSources(Map.of(PRIMARY, primary, REPLICA, replica));
        routing.setDefaultTargetDataSource(primary);
        routing.afterPropertiesSet();
        // Declare the pool defaults (Hikari auto-commit, MySQL REPEATABLE READ) instead of letting the proxy
        // borrow a connection at startup to find them out
        LazyConnectionDataSourceProxy proxy = new LazyConnectionDataSourceProxy();
        proxy.setTargetDataSource(routing);
        proxy.setDefaultAutoCommit(true);
        proxy.setDefaultTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
        proxy.afterPropertiesSet();
        return proxy;
    }

    @Override
    protected Object determineCurrentLookupKey() {
        return TransactionSynchronizationManager.isCurrentTransactionReadOnly() ? REPLICA : PRIMARY;
    }
}
