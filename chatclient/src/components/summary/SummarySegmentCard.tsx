import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format, isSameDay } from 'date-fns';
import { ChevronDown, ChevronRight, CornerDownRight } from 'lucide-react';
import clsx from 'clsx';
import { getDateFnsLocale } from '../../i18n';
import { useTimeFormatPattern } from '../../hooks/useFormattedTime';
import type { RoomSummarySegment } from '../../types/summary';

interface SummarySegmentCardProps {
  segment: RoomSummarySegment;
  onJump: (messageId: number) => void;
  /** Start with the details open (the newest summary) */
  defaultExpanded?: boolean;
}

/**
 * One summary. Every string comes from the LLM and is rendered as plain text (React escapes it); never pass it
 * through HTML or Markdown rendering.
 */
export function SummarySegmentCard({ segment, onJump, defaultExpanded = false }: SummarySegmentCardProps) {
  const { t, i18n } = useTranslation();
  const { short } = useTimeFormatPattern();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const locale = getDateFnsLocale(i18n.language);
  const { content } = segment;

  const range = (() => {
    if (!segment.firstMessageAt || !segment.lastMessageAt) return null;
    const first = new Date(segment.firstMessageAt);
    const last = new Date(segment.lastMessageAt);
    const day = format(first, 'PP', { locale });
    if (isSameDay(first, last)) {
      return `${day}, ${format(first, short, { locale })} – ${format(last, short, { locale })}`;
    }
    return `${day} ${format(first, short, { locale })} – ${format(last, 'PP', { locale })} ${format(last, short, { locale })}`;
  })();

  const topics = content.topics ?? [];
  const decisions = content.decisions ?? [];
  const actionItems = content.actionItems ?? [];
  const openQuestions = content.openQuestions ?? [];
  const hasDetails = topics.length + decisions.length + actionItems.length + openQuestions.length > 0;

  return (
    <article className="rounded-lg border border-gray-200 bg-white p-4">
      <header className="flex items-baseline justify-between gap-2 text-xs text-gray-500 mb-2">
        <span>{range}</span>
        <span className="shrink-0">{t('summary.messages', { count: segment.messageCount })}</span>
      </header>

      <p className="text-sm text-gray-800 whitespace-pre-line">{content.overview}</p>

      {hasDetails && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-3 flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
        >
          {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          {[
            topics.length > 0 && t('summary.topics'),
            decisions.length > 0 && t('summary.decisions'),
            actionItems.length > 0 && t('summary.actionItems'),
            openQuestions.length > 0 && t('summary.openQuestions'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </button>
      )}

      {expanded && (
        <div className="mt-3 space-y-3 text-sm text-gray-700">
          {topics.length > 0 && (
            <Section title={t('summary.topics')}>
              {topics.map((topic, i) => (
                <div key={i} className="mb-2 last:mb-0">
                  <div className="font-medium text-gray-800">{topic.title}</div>
                  {topic.points.length > 0 && (
                    <ul className="list-disc pl-5 mt-1 space-y-0.5">
                      {topic.points.map((point, j) => (
                        <li key={j}>{point}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </Section>
          )}
          {decisions.length > 0 && (
            <Section title={t('summary.decisions')}>
              <BulletList items={decisions} />
            </Section>
          )}
          {actionItems.length > 0 && (
            <Section title={t('summary.actionItems')}>
              <ul className="list-disc pl-5 space-y-0.5">
                {actionItems.map((item, i) => (
                  <li key={i}>
                    {item.owner && <span className="font-medium">{item.owner}: </span>}
                    {item.task}
                    {item.due && <span className="text-gray-500"> ({t('summary.due', { due: item.due })})</span>}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {openQuestions.length > 0 && (
            <Section title={t('summary.openQuestions')}>
              <BulletList items={openQuestions} />
            </Section>
          )}
        </div>
      )}

      {segment.firstMessageId !== null && (
        <button
          type="button"
          onClick={() => onJump(segment.firstMessageId as number)}
          className={clsx('mt-3 flex items-center gap-1 text-xs text-gray-500 hover:text-brand-600')}
        >
          <CornerDownRight className="w-3.5 h-3.5" />
          {t('summary.jump')}
        </button>
      )}
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">{title}</h4>
      {children}
    </section>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc pl-5 space-y-0.5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
