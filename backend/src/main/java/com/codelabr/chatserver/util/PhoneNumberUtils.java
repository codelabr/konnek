package com.codelabr.chatserver.util;

/**
 * Utility class for phone number normalization and matching.
 * Handles Vietnam phone number formats (+84, 0 prefix) and various separators.
 */
public final class PhoneNumberUtils {

    private PhoneNumberUtils() {
        // Utility class, no instantiation
    }

    /**
     * Normalize a phone number by:
     * 1. Removing all non-digit characters (spaces, dashes, parentheses, dots)
     * 2. Converting +84 prefix to 0 prefix
     * 3. Converting 84 prefix (without +) to 0 prefix if length matches
     *
     * @param phoneNumber The phone number to normalize
     * @return Normalized phone number (digits only, starting with 0 for Vietnam numbers)
     */
    public static String normalize(String phoneNumber) {
        if (phoneNumber == null || phoneNumber.isBlank()) {
            return "";
        }

        // Remove all non-digit characters except leading +
        String cleaned = phoneNumber.trim();

        // Handle + prefix before removing non-digits
        boolean hasPlus = cleaned.startsWith("+");

        // Remove all non-digit characters
        String digits = cleaned.replaceAll("\\D", "");

        if (digits.isEmpty()) {
            return "";
        }

        // Handle +84 prefix (becomes 84 after removing +)
        if (hasPlus && digits.startsWith("84") && digits.length() == 11) {
            return "0" + digits.substring(2);
        }

        // Handle 84 prefix without + (if exactly 11 digits, likely Vietnam number)
        if (digits.startsWith("84") && digits.length() == 11) {
            return "0" + digits.substring(2);
        }

        return digits;
    }

    /**
     * Check if two phone numbers match after normalization.
     *
     * @param phone1 First phone number
     * @param phone2 Second phone number
     * @return true if the normalized versions match
     */
    public static boolean matches(String phone1, String phone2) {
        String normalized1 = normalize(phone1);
        String normalized2 = normalize(phone2);

        if (normalized1.isEmpty() || normalized2.isEmpty()) {
            return false;
        }

        return normalized1.equals(normalized2);
    }

}
