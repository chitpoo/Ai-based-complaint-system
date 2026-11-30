package com.grievance.scheduler;

import com.grievance.repository.GrievanceRepository;
import com.grievance.service.GrievanceService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/** Closes RESOLVED grievances the student has not confirmed or rejected within app.confirm.days. */
@Slf4j
@Component
@RequiredArgsConstructor
public class AutoCloseJob {

    private final GrievanceRepository grievanceRepository;
    private final GrievanceService grievanceService;

    @Value("${app.confirm.days:7}")
    private int days;

    @Scheduled(initialDelayString = "${app.escalation.initial-delay-ms:60000}",
            fixedDelayString = "${app.escalation.interval-ms:900000}")
    public void closeUnconfirmed() {
        int closed = 0;
        for (Long id : grievanceRepository.findUnconfirmedResolvedIds(LocalDateTime.now().minusDays(days))) {
            try {
                if (grievanceService.autoClose(id, days)) {
                    closed++;
                }
            } catch (Exception ex) {
                log.error("Could not auto-close grievance {}", id, ex);
            }
        }
        if (closed > 0) {
            log.info("Auto-closed {} unconfirmed grievance(s)", closed);
        }
    }
}
