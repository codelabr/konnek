package com.codelabr.chatserver.util;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Mention tokens in message text: {{mention:userId:displayName}} or {{mention:userId:displayName:avatarUrl}}. */
public final class MentionText {

    private static final Pattern MENTION = Pattern.compile("\\{\\{mention:\\d+:([^:}]+)(?::[^}]*)?\\}\\}");

    private MentionText() {
    }

    /** Replaces mention tokens with "@displayName" (for search indexing and snippets). */
    public static String toPlainText(String text) {
        if (text == null || text.isEmpty()) {
            return text;
        }
        Matcher matcher = MENTION.matcher(text);
        StringBuilder result = new StringBuilder();
        while (matcher.find()) {
            matcher.appendReplacement(result, "@" + Matcher.quoteReplacement(matcher.group(1)));
        }
        matcher.appendTail(result);
        return result.toString();
    }
}
