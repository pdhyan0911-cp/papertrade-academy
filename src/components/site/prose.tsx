import type { ReactNode } from "react";
import { EnglishOnlyNote } from "@/components/t";

/** Shared frame for text pages: About, Terms, Privacy, Risk disclosure. */
export function ProsePage({ title, updated, lead, children }: { title: string; updated?: string; lead?: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl px-4 pt-10 sm:px-5 sm:pt-14">
      <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{title}</h1>
      {updated && <p className="mt-2 text-[13px] text-faint">Last updated {updated}</p>}
      {lead && <p className="mt-4 text-[17px] leading-relaxed text-muted">{lead}</p>}
      <EnglishOnlyNote />
      <div className="mt-8 flex flex-col gap-4 text-[15px] leading-relaxed [&_a]:text-accent [&_a]:underline-offset-2 [&_a:hover]:underline [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:leading-snug [&_li]:pl-1 [&_ul]:ml-5 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2">
        {children}
      </div>
    </article>
  );
}

export function Contact() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return email ? <a href={`mailto:${email}`}>{email}</a> : <span className="text-amber">[contact email not set yet]</span>;
}
