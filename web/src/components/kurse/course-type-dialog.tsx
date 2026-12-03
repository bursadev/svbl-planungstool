"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormDialog, SwitchRow, applyApiErrors } from "@/components/form";
import { Checkbox } from "@/components/ui/checkbox";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api";
import { createCourseType, updateCourseType, type CourseType, type CreateCourseType } from "@/lib/api/course-types";
import { LANGUAGE_LABELS, type Language } from "@/lib/format";
import { COURSE_KIND_LABELS } from "@/lib/labels";
import { NumberInput } from "@/components/data/number-input";
import { RequirementsFields, requirementsSchema, toRequirements, type RequirementOptions } from "./requirements-fields";

const integerMessage = "Ganze Zahl ab 1.";
const LANGUAGES = Object.keys(LANGUAGE_LABELS) as Language[];

/** Mirrors `CreateCourseTypeDto`; the min ≤ max rule is the backend's 400, checked here first. */
const schema = z
  .object({
    code: z.string().trim().min(1, "Pflichtfeld."),
    name: z.string().trim().min(1, "Pflichtfeld."),
    kind: z.enum(["uk", "adult", "exam"], { error: "Ungültiger Wert." }),
    durationDays: z.number({ error: integerMessage }).int(integerMessage).min(1, integerMessage),
    maySpanWeeks: z.boolean(),
    languages: z.array(z.enum(["de", "fr", "it"])).min(1, "Mindestens eine Sprache."),
    minParticipants: z.number({ error: integerMessage }).int(integerMessage).min(1, integerMessage).nullable(),
    maxParticipants: z.number({ error: integerMessage }).int(integerMessage).min(1, integerMessage),
    requirements: requirementsSchema,
  })
  .refine((values) => values.minParticipants === null || values.minParticipants <= values.maxParticipants, {
    path: ["minParticipants"],
    message: "Die Mindestteilnehmerzahl liegt über dem Maximum.",
  });

type FormValues = z.infer<typeof schema>;

function toFormValues(courseType?: CourseType): FormValues {
  return {
    code: courseType?.code ?? "",
    name: courseType?.name ?? "",
    kind: courseType?.kind ?? "uk",
    durationDays: courseType?.durationDays ?? 1,
    maySpanWeeks: courseType?.maySpanWeeks ?? false,
    languages: courseType?.languages ?? ["de"],
    minParticipants: courseType?.minParticipants ?? null,
    maxParticipants: courseType?.maxParticipants ?? 12,
    requirements: toRequirements(courseType),
  };
}

function toDto(values: FormValues): CreateCourseType {
  return {
    code: values.code,
    name: values.name,
    kind: values.kind,
    durationDays: values.durationDays,
    maySpanWeeks: values.maySpanWeeks,
    languages: values.languages,
    minParticipants: values.minParticipants,
    maxParticipants: values.maxParticipants,
    requirements: values.requirements,
  };
}

type CourseTypeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present for «Kurstyp bearbeiten», absent for «Kurstyp anlegen». */
  courseType?: CourseType;
  options: RequirementOptions;
  /** The tab shown on opening; the row menu's «Anforderungen» opens the second one. */
  initialTab?: CourseTypeTab;
};

export type CourseTypeTab = "general" | "requirements";

/** Create and edit share this wide dialog: «Allgemein» and «Anforderungen» are saved together. */
export function CourseTypeDialog({
  open,
  onOpenChange,
  courseType,
  options,
  initialTab = "general",
}: CourseTypeDialogProps) {
  const [tab, setTab] = useState<CourseTypeTab>(initialTab);
  // Each opening starts on the requested tab (adjusted while rendering, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setTab(initialTab);
  }
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(courseType),
  });

  useEffect(() => {
    if (!open) return;
    form.reset(toFormValues(courseType));
  }, [open, courseType, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (courseType) await updateCourseType(courseType.id, toDto(values));
      else await createCourseType(toDto(values));
      toast.success("Kurstyp gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      // 409 «Code ist bereits vergeben.»: the code is the only unique column.
      if (error instanceof ApiError && error.status === 409) {
        setTab("general");
        form.setError("code", { type: "server", message: error.message }, { shouldFocus: true });
        return;
      }
      applyApiErrors(form, error);
    }
  }

  const requirements = useWatch({ control: form.control, name: "requirements" });
  const requirementCount = requirements.qualificationIds.length + requirements.devices.length;

  return (
    <FormDialog
      title={courseType ? "Kurstyp bearbeiten" : "Kurstyp anlegen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
      // Show the tab holding the first error; the other tab's fields are not visible.
      onInvalid={(errors) =>
        setTab(errors.requirements && Object.keys(errors).length === 1 ? "requirements" : "general")
      }
      width="wide"
    >
      <Tabs value={tab} onValueChange={(value) => setTab(value as CourseTypeTab)}>
        <TabsList>
          <TabsTrigger value="general">Allgemein</TabsTrigger>
          <TabsTrigger value="requirements">
            Anforderungen
            {requirementCount ? <span className="font-mono text-xs tabular-nums">{requirementCount}</span> : null}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="general" forceMount className="flex flex-col gap-3.5 pt-2 data-[state=inactive]:hidden">
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Code</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" className="font-mono" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <FormField
              control={form.control}
              name="kind"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Art</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Object.entries(COURSE_KIND_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="durationDays"
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>Dauer in Tagen</FormLabel>
                  <FormControl>
                    <NumberInput {...field} value={value} onChange={onChange} min={1} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="maySpanWeeks"
              render={({ field }) => (
                <SwitchRow label="Wochenübergreifend" checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="languages"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Sprachen</FormLabel>
                <div className="flex h-8 flex-wrap items-center gap-x-5 gap-y-2">
                  {LANGUAGES.map((language) => (
                    <label key={language} className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={field.value.includes(language)}
                        onCheckedChange={(checked) =>
                          field.onChange(
                            checked === true
                              ? LANGUAGES.filter((l) => l === language || field.value.includes(l))
                              : field.value.filter((l) => l !== language),
                          )
                        }
                      />
                      {LANGUAGE_LABELS[language]}
                    </label>
                  ))}
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="minParticipants"
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>Min. Teilnehmende</FormLabel>
                  <FormControl>
                    <NumberInput {...field} value={value} onChange={onChange} min={1} nullable placeholder="optional" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="maxParticipants"
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>Max. Teilnehmende</FormLabel>
                  <FormControl>
                    <NumberInput {...field} value={value} onChange={onChange} min={1} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </TabsContent>
        <TabsContent
          value="requirements"
          forceMount
          className="flex flex-col gap-3.5 pt-2 data-[state=inactive]:hidden"
        >
          <p className="text-sm text-muted-foreground">
            Was ein Ausbilder mitbringen und was am Standort bereitstehen muss.
          </p>
          <RequirementsFields control={form.control as never} options={options} />
        </TabsContent>
      </Tabs>
    </FormDialog>
  );
}
