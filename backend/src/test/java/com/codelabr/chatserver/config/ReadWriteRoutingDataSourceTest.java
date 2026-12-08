package com.codelabr.chatserver.config;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.sql.Connection;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ReadWriteRoutingDataSourceTest {

    private static DataSource mockDataSource() throws Exception {
        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        when(connection.getAutoCommit()).thenReturn(true);
        when(dataSource.getConnection()).thenReturn(connection);
        return dataSource;
    }

    @Test
    void readOnlyTransactionsUseTheReplicaAndOthersThePrimary() throws Exception {
        DataSource primary = mockDataSource();
        DataSource replica = mockDataSource();
        DataSource routing = ReadWriteRoutingDataSource.create(primary, replica);
        TransactionTemplate tx = new TransactionTemplate(new DataSourceTransactionManager(routing));

        tx.setReadOnly(true);
        tx.executeWithoutResult(status -> touch(routing));
        verify(replica, times(1)).getConnection();
        verify(primary, never()).getConnection();

        tx.setReadOnly(false);
        tx.executeWithoutResult(status -> touch(routing));
        verify(primary, times(1)).getConnection();
        verify(replica, times(1)).getConnection();
    }

    @Test
    void workOutsideATransactionUsesThePrimary() throws Exception {
        DataSource primary = mockDataSource();
        DataSource replica = mockDataSource();
        DataSource routing = ReadWriteRoutingDataSource.create(primary, replica);

        try (Connection connection = routing.getConnection()) {
            connection.createStatement();
        }
        verify(primary, times(1)).getConnection();
        verify(replica, never()).getConnection();
    }

    private static void touch(DataSource dataSource) {
        try {
            // The lazy proxy fetches the real connection on first real use
            org.springframework.jdbc.datasource.DataSourceUtils.getConnection(dataSource).createStatement();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
