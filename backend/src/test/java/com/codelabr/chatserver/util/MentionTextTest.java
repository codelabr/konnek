package com.codelabr.chatserver.util;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class MentionTextTest {

    @Test
    void replacesMentionTokensWithDisplayNames() {
        String text = "Hi {{mention:12:Bob Tran:/api/media/user-avatars/x.png}} and {{mention:7:Alice}}!";

        assertThat(MentionText.toPlainText(text)).isEqualTo("Hi @Bob Tran and @Alice!");
    }

    @Test
    void keepsSpecialCharactersInNamesLiteral() {
        assertThat(MentionText.toPlainText("{{mention:1:$1 \\ name}}")).isEqualTo("@$1 \\ name");
    }

    @Test
    void leavesTextWithoutMentionsAndEmptyValuesUnchanged() {
        assertThat(MentionText.toPlainText("plain text")).isEqualTo("plain text");
        assertThat(MentionText.toPlainText("")).isEmpty();
        assertThat(MentionText.toPlainText(null)).isNull();
    }
}
