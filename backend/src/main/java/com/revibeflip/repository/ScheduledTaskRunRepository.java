package com.revibeflip.repository;

import com.revibeflip.entity.ScheduledTaskRun;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ScheduledTaskRunRepository extends JpaRepository<ScheduledTaskRun, Long> {

    Optional<ScheduledTaskRun> findByTaskKey(String taskKey);

    List<ScheduledTaskRun> findAllByOrderByTaskKeyAsc();
}
