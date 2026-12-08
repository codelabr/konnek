package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.ExternalContact;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ExternalContactDTO;
import com.codelabr.chatserver.dto.ExternalContactRequest;
import com.codelabr.chatserver.repository.ExternalContactRepository;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ExternalContactService {

    private final ExternalContactRepository contactRepository;
    private final UserService userService;

    /**
     * Get all contacts for the current user
     */
    @Transactional(readOnly = true)
    public List<ExternalContactDTO> getContacts(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        return contactRepository.findByUserIdOrderByNameAsc(user.getId())
                .stream()
                .map(ExternalContactDTO::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Get contacts with pagination
     */
    @Transactional(readOnly = true)
    public Page<ExternalContactDTO> getContacts(String keycloakId, Pageable pageable) {
        User user = userService.findByKeycloakId(keycloakId);
        return contactRepository.findByUserId(user.getId(), pageable)
                .map(ExternalContactDTO::fromEntity);
    }

    /**
     * Search contacts by name or phone number
     */
    @Transactional(readOnly = true)
    public List<ExternalContactDTO> searchContacts(String keycloakId, String query) {
        User user = userService.findByKeycloakId(keycloakId);
        return contactRepository.searchContacts(user.getId(), com.codelabr.chatserver.util.QueryUtils.escapeLike(query))
                .stream()
                .map(ExternalContactDTO::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Get a contact by ID
     */
    @Transactional(readOnly = true)
    public ExternalContactDTO getContact(String keycloakId, Long contactId) {
        User user = userService.findByKeycloakId(keycloakId);
        ExternalContact contact = contactRepository.findById(contactId)
                .orElseThrow(() -> new RuntimeException("Contact not found"));

        if (!contact.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Contact not found");
        }

        return ExternalContactDTO.fromEntity(contact);
    }

    /**
     * Find contact by phone number
     */
    @Transactional(readOnly = true)
    public Optional<ExternalContactDTO> findByPhoneNumber(String keycloakId, String phoneNumber) {
        User user = userService.findByKeycloakId(keycloakId);
        return contactRepository.findByUserIdAndPhoneNumber(user.getId(), phoneNumber)
                .map(ExternalContactDTO::fromEntity);
    }

    /**
     * Create a new contact
     */
    @Transactional
    public ExternalContactDTO createContact(String keycloakId, ExternalContactRequest request) {
        User user = userService.findByKeycloakId(keycloakId);

        // Check for duplicate phone number
        if (contactRepository.existsByUserIdAndPhoneNumber(user.getId(), request.getPhoneNumber())) {
            throw new RuntimeException("Contact with this phone number already exists");
        }

        ExternalContact contact = ExternalContact.builder()
                .user(user)
                .name(request.getName())
                .phoneNumber(request.getPhoneNumber())
                .email(request.getEmail())
                .notes(request.getNotes())
                .avatarUrl(request.getAvatarUrl())
                .build();

        ExternalContact saved = contactRepository.save(contact);
        log.info("Contact created: {} for user {}", saved.getName(), user.getUsername());

        return ExternalContactDTO.fromEntity(saved);
    }

    /**
     * Update an existing contact
     */
    @Transactional
    public ExternalContactDTO updateContact(String keycloakId, Long contactId, ExternalContactRequest request) {
        User user = userService.findByKeycloakId(keycloakId);
        ExternalContact contact = contactRepository.findById(contactId)
                .orElseThrow(() -> new RuntimeException("Contact not found"));

        if (!contact.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Contact not found");
        }

        // Check for duplicate phone number (if changing)
        if (!contact.getPhoneNumber().equals(request.getPhoneNumber()) &&
            contactRepository.existsByUserIdAndPhoneNumber(user.getId(), request.getPhoneNumber())) {
            throw new RuntimeException("Contact with this phone number already exists");
        }

        contact.setName(request.getName());
        contact.setPhoneNumber(request.getPhoneNumber());
        contact.setEmail(request.getEmail());
        contact.setNotes(request.getNotes());
        contact.setAvatarUrl(request.getAvatarUrl());

        ExternalContact saved = contactRepository.save(contact);
        log.info("Contact updated: {} for user {}", saved.getName(), user.getUsername());

        return ExternalContactDTO.fromEntity(saved);
    }

    /**
     * Delete a contact
     */
    @Transactional
    public void deleteContact(String keycloakId, Long contactId) {
        User user = userService.findByKeycloakId(keycloakId);
        ExternalContact contact = contactRepository.findById(contactId)
                .orElseThrow(() -> new RuntimeException("Contact not found"));

        if (!contact.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Contact not found");
        }

        contactRepository.delete(contact);
        log.info("Contact deleted: {} for user {}", contact.getName(), user.getUsername());
    }
}
