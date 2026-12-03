"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { applyApiErrors } from "@/components/form/api-errors";
import { FormDialog } from "@/components/form/form-dialog";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import { createSchoolClass, updateSchoolClass, type SchoolClass } from "@/lib/api/vocational-schools";

/** Mirrors `CreateSchoolClassDto`: the code, unique per school. */
const schema = z.object({
  code: z.string().trim().min(1, "Pflichtfeld."),
});

type FormValues = z.infer<typeof schema>;

function toFormValues(schoolClass?: Pick<SchoolClass, "code">): FormValues {
  return { code: schoolClass?.code ?? "" };
}

type SchoolClassDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schoolId: string;
  /** Present for «Klasse bearbeiten», absent for «Klasse anlegen». */
  schoolClass?: Pick<SchoolClass, "id" | "code">;
};

export function SchoolClassDialog({ open, onOpenChange, schoolId, schoolClass }: SchoolClassDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(schoolClass),
  });

  useEffect(() => {
    if (open) form.reset(toFormValues(schoolClass));
  }, [open, schoolClass, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (schoolClass) {
        await updateSchoolClass(schoolClass.id, values);
        toast.success("Klasse gespeichert");
        onOpenChange(false);
        router.refresh();
        return;
      }
      // A new class opens at once: its Lernende are imported or entered there.
      const created = await createSchoolClass(schoolId, values);
      toast.success("Klasse angelegt");
      onOpenChange(false);
      router.push(`/berufsschulen/${schoolId}/klassen/${created.id}`);
    } catch (error) {
      // 409 «Code ist an dieser Schule bereits vergeben.» belongs under the code field.
      if (error instanceof ApiError && error.status === 409) {
        form.setError("code", { type: "server", message: error.message }, { shouldFocus: true });
        return;
      }
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={schoolClass ? "Klasse bearbeiten" : "Klasse anlegen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      <FormField
        control={form.control}
        name="code"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Code</FormLabel>
            <FormControl>
              <Input {...field} placeholder="z. B. LOG26a" autoComplete="off" className="font-mono" />
            </FormControl>
            <FormDescription>
              Wie im Export der Berufsschule. Den Jahrgang erhält die Klasse über ihre Lernenden.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </FormDialog>
  );
}
