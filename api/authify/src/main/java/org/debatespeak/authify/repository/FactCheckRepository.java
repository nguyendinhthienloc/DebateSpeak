package org.debatespeak.authify.repository;
import org.debatespeak.authify.entity.FactCheckEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface FactCheckRepository extends JpaRepository<FactCheckEntity, UUID> { Optional<FactCheckEntity> findByRoomId(UUID roomId); }
