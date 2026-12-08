package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.ExternalContactDTO;
import com.codelabr.chatserver.dto.ExternalContactRequest;
import com.codelabr.chatserver.service.ExternalContactService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/contacts/external")
@RequiredArgsConstructor
public class ExternalContactController {

    private final ExternalContactService contactService;

    /**
     * Get all external contacts for the current user
     */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<ExternalContactDTO>> getContacts(@AuthenticationPrincipal Jwt jwt) {
        List<ExternalContactDTO> contacts = contactService.getContacts(jwt.getSubject());
        return ResponseEntity.ok(contacts);
    }

    /**
     * Get external contacts with pagination
     */
    @GetMapping("/paged")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Page<ExternalContactDTO>> getContactsPaged(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Page<ExternalContactDTO> contacts = contactService.getContacts(
                jwt.getSubject(),
                PageRequest.of(page, size, Sort.by("name").ascending())
        );
        return ResponseEntity.ok(contacts);
    }

    /**
     * Search contacts by name or phone number
     */
    @GetMapping("/search")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<ExternalContactDTO>> searchContacts(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String query) {
        List<ExternalContactDTO> contacts = contactService.searchContacts(jwt.getSubject(), query);
        return ResponseEntity.ok(contacts);
    }

    /**
     * Get a specific contact by ID
     */
    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ExternalContactDTO> getContact(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        ExternalContactDTO contact = contactService.getContact(jwt.getSubject(), id);
        return ResponseEntity.ok(contact);
    }

    /**
     * Find contact by phone number
     */
    @GetMapping("/by-phone")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ExternalContactDTO> findByPhoneNumber(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String phoneNumber) {
        return contactService.findByPhoneNumber(jwt.getSubject(), phoneNumber)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Create a new external contact
     */
    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ExternalContactDTO> createContact(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ExternalContactRequest request) {
        ExternalContactDTO contact = contactService.createContact(jwt.getSubject(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(contact);
    }

    /**
     * Update an existing contact
     */
    @PutMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ExternalContactDTO> updateContact(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @Valid @RequestBody ExternalContactRequest request) {
        ExternalContactDTO contact = contactService.updateContact(jwt.getSubject(), id, request);
        return ResponseEntity.ok(contact);
    }

    /**
     * Delete a contact
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteContact(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        contactService.deleteContact(jwt.getSubject(), id);
        return ResponseEntity.ok().build();
    }
}
