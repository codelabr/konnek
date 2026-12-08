package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.CreateClassificationRequest;
import com.codelabr.chatserver.dto.UpdateClassificationRequest;
import com.codelabr.chatserver.dto.UserClassificationDTO;
import com.codelabr.chatserver.service.UserClassificationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/classifications")
@RequiredArgsConstructor
public class UserClassificationController {

    private final UserClassificationService classificationService;

    /**
     * Get all classifications for the current user
     */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<UserClassificationDTO>> getClassifications(@AuthenticationPrincipal Jwt jwt) {
        List<UserClassificationDTO> classifications = classificationService.getClassifications(jwt.getSubject());
        return ResponseEntity.ok(classifications);
    }

    /**
     * Get a specific classification by ID
     */
    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserClassificationDTO> getClassification(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        UserClassificationDTO classification = classificationService.getClassification(jwt.getSubject(), id);
        return ResponseEntity.ok(classification);
    }

    /**
     * Create a new classification
     */
    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserClassificationDTO> createClassification(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateClassificationRequest request) {
        UserClassificationDTO classification = classificationService.createClassification(jwt.getSubject(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(classification);
    }

    /**
     * Update an existing classification
     */
    @PutMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserClassificationDTO> updateClassification(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @Valid @RequestBody UpdateClassificationRequest request) {
        UserClassificationDTO classification = classificationService.updateClassification(jwt.getSubject(), id, request);
        return ResponseEntity.ok(classification);
    }

    /**
     * Delete a classification
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteClassification(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        classificationService.deleteClassification(jwt.getSubject(), id);
        return ResponseEntity.noContent().build();
    }

    /**
     * Reorder classifications
     */
    @PostMapping("/reorder")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<UserClassificationDTO>> reorderClassifications(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody ReorderRequest request) {
        List<UserClassificationDTO> classifications = classificationService.reorderClassifications(
                jwt.getSubject(), request.orderedIds());
        return ResponseEntity.ok(classifications);
    }

    record ReorderRequest(List<Long> orderedIds) {}
}
