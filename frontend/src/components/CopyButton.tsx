import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from './ui';

type Props = { text: string; label: string; copiedLabel: string; variant?: 'primary' | 'secondary'; onCopied?: () => void };

export function CopyButton({ text, label, copiedLabel, variant, onCopied }: Props) {
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      window.prompt(label, text); // Clipboard access needs https; let people copy by hand.
    }
    onCopied?.();
  };

  return (
    <Button variant={variant} onClick={copy}>
      {isCopied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span aria-live="polite">{isCopied ? copiedLabel : label}</span>
    </Button>
  );
}
