"use client";

import { ArrowDownIcon, ArrowUpIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LocationOption } from "./options";

type LocationOrderFieldProps = {
  /** Location ids in order of preference; the first is the Heimstandort. */
  value: string[];
  onChange: (value: string[]) => void;
  locations: LocationOption[];
  /** For the «Standort hinzufügen» select, so the form label points at it. */
  id?: string;
};

/**
 * «Einsatzstandorte»: an ordered list of Standorte, the first one being the Heimstandort. Rows move
 * up and down with buttons; a select below adds the Standorte that are not listed yet.
 */
export function LocationOrderField({ value, onChange, locations, id }: LocationOrderFieldProps) {
  const byId = new Map(locations.map((location) => [location.id, location]));
  const rest = locations.filter((location) => !value.includes(location.id));

  function move(index: number, delta: -1 | 1) {
    const next = [...value];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 ? (
        <ol className="flex flex-col divide-y rounded-lg text-sm ring-1 ring-foreground/10">
          {value.map((locationId, index) => {
            const name = byId.get(locationId)?.name ?? "Unbekannter Standort";
            return (
              <li key={locationId} className="flex items-center gap-2 py-1 ps-3 pe-1">
                <span className="w-4 font-mono text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {index === 0 ? <Badge variant="outline">Heimstandort</Badge> : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${name} nach oben`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${name} nach unten`}
                  disabled={index === value.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownIcon />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${name} entfernen`}
                  onClick={() => onChange(value.filter((other) => other !== locationId))}
                >
                  <XIcon />
                </Button>
              </li>
            );
          })}
        </ol>
      ) : null}
      {rest.length > 0 ? (
        // Keyed by the list length, so the select is empty again after each pick.
        <Select key={value.length} onValueChange={(locationId) => onChange([...value, locationId])}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder={value.length ? "Weiteren Standort hinzufügen" : "Heimstandort wählen"} />
          </SelectTrigger>
          <SelectContent>
            {rest.map((location) => (
              <SelectItem key={location.id} value={location.id}>
                {location.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
    </div>
  );
}
