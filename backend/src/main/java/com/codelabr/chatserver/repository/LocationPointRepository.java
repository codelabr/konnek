package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.LocationPoint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface LocationPointRepository extends JpaRepository<LocationPoint, Long> {

    @Query("SELECT lp FROM LocationPoint lp WHERE lp.location.id = :locationId ORDER BY lp.recordedAt ASC")
    List<LocationPoint> findByLocationIdOrderByRecordedAtAsc(@Param("locationId") Long locationId);

    @Query("SELECT lp FROM LocationPoint lp WHERE lp.location.id = :locationId " +
           "AND lp.recordedAt >= :from AND lp.recordedAt <= :to " +
           "ORDER BY lp.recordedAt ASC")
    List<LocationPoint> findByLocationIdAndTimeRange(
            @Param("locationId") Long locationId,
            @Param("from") Instant from,
            @Param("to") Instant to
    );

    @Query("SELECT COUNT(lp) FROM LocationPoint lp WHERE lp.location.id = :locationId")
    Long countByLocationId(@Param("locationId") Long locationId);
}
