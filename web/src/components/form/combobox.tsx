"use client";

import { useState, type ComponentProps } from "react";
import { ChevronsUpDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ComboboxOption = {
  value: string;
  label: string;
  /** Extra words the search matches but the list does not show (e.g. the long name behind a short name). */
  keywords?: string[];
};

type ComboboxProps = Omit<ComponentProps<typeof Button>, "value" | "onChange" | "children"> & {
  /** The selected option's value; `""` when nothing is selected. */
  value: string;
  onChange: (value: string) => void;
  options: ComboboxOption[];
  /** Shown on the trigger while nothing is selected. */
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Adds a first entry that clears the selection (value `""`), e.g. «Keine Klasse». */
  clearLabel?: string;
};

/** Lower case without accents, so «zurich» finds «Zürich». */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Every typed word must occur in the option's label or keywords. Replaces cmdk's fuzzy scoring,
 * which matches letters scattered across a long name and so barely narrows a list of schools.
 */
function matches(_value: string, search: string, keywords: string[] = []): number {
  const haystack = normalize(keywords.join(" "));
  return normalize(search)
    .split(/\s+/)
    .every((word) => haystack.includes(word))
    ? 1
    : 0;
}

/**
 * Select with a search field, for lists too long to scan (Berufsschulen, Klassen). Works inside
 * `FormControl`: the id and ARIA attributes it passes land on the trigger button.
 */
export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = "Suchen",
  emptyText = "Keine Treffer.",
  clearLabel,
  className,
  ...buttonProps
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  function select(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full min-w-0 justify-between font-normal", !selected && "text-muted-foreground", className)}
          {...buttonProps}
        >
          <span className="min-w-0 truncate">{selected ? selected.label : (clearLabel ?? placeholder)}</span>
          <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-56 p-0">
        <Command filter={matches}>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {clearLabel ? (
                <CommandItem
                  value={clearLabel}
                  keywords={[clearLabel]}
                  data-checked={value === ""}
                  onSelect={() => select("")}
                >
                  <span className="text-muted-foreground">{clearLabel}</span>
                </CommandItem>
              ) : null}
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  // `value` only identifies the item (two options may share a label); the search reads the keywords.
                  value={option.value}
                  keywords={[option.label, ...(option.keywords ?? [])]}
                  data-checked={option.value === value}
                  onSelect={() => select(option.value)}
                >
                  <span className="truncate">{option.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
