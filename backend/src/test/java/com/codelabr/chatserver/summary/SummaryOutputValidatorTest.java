package com.codelabr.chatserver.summary;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SummaryOutputValidatorTest {

    private final SummaryOutputValidator validator = new SummaryOutputValidator(new JsonMapper());

    @Test
    void parsesAValidAnswer() {
        SummaryContent content = validator.parse("""
                {"overview":"The team planned the release.",
                 "topics":[{"title":"Release","points":["Freeze on Thursday","Ship on Friday"]}],
                 "decisions":["Ship on Friday"],
                 "actionItems":[{"owner":"Bob","task":"Write the release notes","due":"Thursday"},
                                {"owner":null,"task":"Book the room","due":null}],
                 "openQuestions":["Who is on call?"]}
                """);

        assertThat(content.overview()).isEqualTo("The team planned the release.");
        assertThat(content.topics()).containsExactly(
                new SummaryContent.Topic("Release", java.util.List.of("Freeze on Thursday", "Ship on Friday")));
        assertThat(content.decisions()).containsExactly("Ship on Friday");
        assertThat(content.actionItems()).containsExactly(
                new SummaryContent.ActionItem("Bob", "Write the release notes", "Thursday"),
                new SummaryContent.ActionItem(null, "Book the room", null));
        assertThat(content.openQuestions()).containsExactly("Who is on call?");
    }

    @Test
    void acceptsACodeFenceAndMissingLists() {
        SummaryContent content = validator.parse("```json\n{\"overview\":\"Short chat.\"}\n```");

        assertThat(content.overview()).isEqualTo("Short chat.");
        assertThat(content.topics()).isEmpty();
        assertThat(content.decisions()).isEmpty();
        assertThat(content.actionItems()).isEmpty();
        assertThat(content.openQuestions()).isEmpty();
    }

    @Test
    void rejectsAnswersThatAreNotJsonOrHaveNoOverview() {
        assertThatThrownBy(() -> validator.parse("Sure! Here is the summary: ...")).isInstanceOf(InvalidSummaryException.class);
        assertThatThrownBy(() -> validator.parse("{\"overview\":\"  \"}")).isInstanceOf(InvalidSummaryException.class);
        assertThatThrownBy(() -> validator.parse("[\"overview\"]")).isInstanceOf(InvalidSummaryException.class);
        assertThatThrownBy(() -> validator.parse("")).isInstanceOf(InvalidSummaryException.class);
    }

    @Test
    void capsListsAndStringLengthsAndDropsBlankOrWrongTypedEntries() {
        String many = IntStream.range(0, 20).mapToObj(i -> "\"d" + i + "\"").collect(Collectors.joining(","));
        String topics = IntStream.range(0, 9)
                .mapToObj(i -> "{\"title\":\"t" + i + "\",\"points\":[" + many + "]}")
                .collect(Collectors.joining(","));
        SummaryContent content = validator.parse("{\"overview\":\"" + "o".repeat(2000) + "\","
                + "\"topics\":[" + topics + ",{\"title\":\" \",\"points\":[]}],"
                + "\"decisions\":[" + many + ",42,\"\"],"
                + "\"actionItems\":[{\"owner\":\"x\",\"task\":\"\"},{\"task\":\"" + "k".repeat(500) + "\"}],"
                + "\"openQuestions\":\"not a list\"}");

        assertThat(content.overview()).hasSize(SummaryOutputValidator.MAX_OVERVIEW_CHARS).endsWith("…");
        assertThat(content.topics()).hasSize(SummaryOutputValidator.MAX_TOPICS);
        assertThat(content.topics().getFirst().points()).hasSize(SummaryOutputValidator.MAX_POINTS);
        assertThat(content.decisions()).hasSize(SummaryOutputValidator.MAX_LIST_ENTRIES);
        assertThat(content.actionItems()).hasSize(1);
        assertThat(content.actionItems().getFirst().task()).hasSize(SummaryOutputValidator.MAX_ITEM_CHARS);
        assertThat(content.openQuestions()).isEmpty();
    }

    @Test
    void removesControlCharactersAndFoldsWhitespace() {
        SummaryContent content = validator.parse("{\"overview\":\"Line one\\nline\\u0007 two\\t\\tend\"}");

        assertThat(content.overview()).isEqualTo("Line one line two end");
    }

    @Test
    void storesTheSchemaShape() {
        SummaryContent content = validator.parse("""
                {"overview":"o","actionItems":[{"owner":null,"task":"t","due":null}]}
                """);

        Map<String, Object> map = content.toMap();
        assertThat(map).containsOnlyKeys("overview", "topics", "decisions", "actionItems", "openQuestions");
        assertThat(map.get("actionItems").toString()).isEqualTo("[{owner=null, task=t, due=null}]");
    }
}
