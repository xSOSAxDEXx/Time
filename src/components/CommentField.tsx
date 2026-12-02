import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { radius, space, type, useTheme } from '@/theme';

/** How long typing pauses before the comment saves. */
const SAVE_AFTER_MS = 600;

type Props = {
  value: string;
  onSave: (comment: string) => void;
};

/**
 * A day's comment that saves as you type (owner request, 2 Dec 2026: it
 * only saved when the box lost focus, so going back while typing could
 * lose it). Saves after a short pause, when the box loses focus, and when
 * the screen closes or moves to another day.
 */
export function CommentField({ value, onSave }: Props) {
  const { colors } = useTheme();
  // What's being typed; null when nothing is waiting to save.
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  }, [onSave]);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const text = pending.current;
    pending.current = null;
    if (text != null) save.current(text);
  };

  // Saves what's waiting when the screen closes (key the field by date, so
  // moving to another day closes this one first).
  useEffect(() => flush, []);

  const change = (text: string) => {
    setDraft(text);
    pending.current = text;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_AFTER_MS);
  };

  return (
    <TextInput
      value={draft ?? value}
      onChangeText={change}
      onBlur={() => {
        flush();
        setDraft(null);
      }}
      multiline
      accessibilityLabel="Comment"
      placeholder="Anything worth remembering about this day"
      placeholderTextColor={colors.textMuted}
      style={[
        type.body,
        styles.comment,
        { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  comment: {
    minHeight: 96,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: space.md,
    textAlignVertical: 'top',
  },
});
