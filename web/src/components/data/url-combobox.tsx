"use client";

import { Suspense, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Combobox, type ComboboxOption } from "@/components/form/combobox";
import { cn } from "@/lib/utils";

type UrlComboboxProps = {
  /** Query parameter the selection is written to; removed for «Alle». */
  param: string;
  options: ComboboxOption[];
  /** Entry that clears the filter, e.g. «Alle Berufsschulen». */
  allLabel: string;
  /** Accessible name of the field, e.g. «Berufsschule». */
  label: string;
  searchPlaceholder?: string;
  /** Parameters that depend on this one and are dropped when it changes (the Klasse of a Berufsschule). */
  resets?: string[];
  className?: string;
};

/**
 * `UrlSelect` with a search field, for filters with too many options to scan. Same contract: the
 * selection lives in the URL, a value that is not among the options falls back to «Alle».
 */
export function UrlCombobox(props: UrlComboboxProps) {
  return (
    <Suspense fallback={<ComboboxView {...props} value="" disabled />}>
      <SyncedCombobox {...props} />
    </Suspense>
  );
}

function SyncedCombobox(props: UrlComboboxProps) {
  const { param, options, resets = [] } = props;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const requested = searchParams.get(param);
  const value = requested && options.some((option) => option.value === requested) ? requested : "";

  function handleChange(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    // A new filter starts on the first page.
    params.delete("seite");
    for (const dependent of resets) params.delete(dependent);
    if (next === "") params.delete(param);
    else params.set(param, next);
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return <ComboboxView {...props} value={value} onChange={handleChange} pending={isPending} />;
}

type ComboboxViewProps = UrlComboboxProps & {
  value: string;
  onChange?: (value: string) => void;
  pending?: boolean;
  disabled?: boolean;
};

function ComboboxView({
  options,
  allLabel,
  label,
  searchPlaceholder,
  className,
  value,
  onChange,
  pending,
  disabled,
}: ComboboxViewProps) {
  return (
    <Combobox
      value={value}
      onChange={onChange ?? (() => {})}
      options={options}
      placeholder={allLabel}
      clearLabel={allLabel}
      searchPlaceholder={searchPlaceholder}
      aria-label={label}
      aria-busy={pending}
      disabled={disabled}
      // «Alle …» is a state of the filter, not a placeholder: same text colour as a selection.
      className={cn("bg-card text-foreground", value !== "" && "border-accent/30 bg-accent-soft text-accent", className)}
    />
  );
}
