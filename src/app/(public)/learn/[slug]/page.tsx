import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DoneButton } from "@/components/learn/progress-widgets";
import { BackLink, LessonBody } from "@/components/learn/lesson-body";
import { AdSenseScript } from "@/components/site/adsense";
import { JsonLd } from "@/components/site/json-ld";
import { T } from "@/components/t";
import { buttonClass } from "@/components/ui";
import { articleLd, breadcrumbLd, graph, pageMeta } from "@/lib/seo";
import { LESSONS, lessonBySlug, lessonWordCount, levelById, neighbours } from "@/lib/learn/curriculum";

export const dynamicParams = false;

export function generateStaticParams() {
  return LESSONS.map((l) => ({ slug: l.slug }));
}

export async function generateMetadata(props: PageProps<"/learn/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const lesson = lessonBySlug(slug);
  if (!lesson) return {};
  return pageMeta({ title: lesson.title, description: lesson.summary, path: `/learn/${lesson.slug}` });
}

export default async function LessonPage(props: PageProps<"/learn/[slug]">) {
  const { slug } = await props.params;
  const lesson = lessonBySlug(slug);
  if (!lesson) notFound();
  const level = levelById(lesson.level);
  const { prev, next } = neighbours(lesson.slug);

  return (
    <article className="mx-auto max-w-2xl px-4 pt-8 sm:px-5 sm:pt-12">
      <AdSenseScript />
      <JsonLd
        data={graph(
          articleLd({ title: lesson.title, description: lesson.summary, path: `/learn/${lesson.slug}`, section: level.title, words: lessonWordCount(lesson) }),
          breadcrumbLd([
            { name: "Course", path: "/learn" },
            { name: lesson.title, path: `/learn/${lesson.slug}` },
          ]),
        )}
      />
      <BackLink href="/learn">
        <T k="learn.backToCourse" />
      </BackLink>
      <p className="mt-6 text-[13px] font-medium text-amber">
        <T k="learn.levelN" vars={{ n: level.id }} /> · {level.title}
      </p>
      <h1 className="mt-1 text-3xl font-semibold leading-tight tracking-tight">{lesson.title}</h1>
      <p className="num mt-2 text-[13px] text-faint">
        <T k="learn.minutes" vars={{ n: lesson.minutes }} />
      </p>
      <p className="mt-4 text-[17px] leading-relaxed text-muted">{lesson.summary}</p>
      <hr className="my-6 border-line" />
      <LessonBody blocks={lesson.blocks} />

      <div className="mt-10 flex flex-col gap-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center gap-3">
          <DoneButton slug={lesson.slug} />
          {!next || next.level !== lesson.level ? (
            <Link href={`/learn/quiz/${level.slug}`} className={buttonClass("primary")}>
              <T k="learn.takeQuiz" />
            </Link>
          ) : null}
        </div>
        <nav className="flex items-stretch justify-between gap-3" aria-label="Lessons">
          {prev ? (
            <Link href={`/learn/${prev.slug}`} className="flex max-w-[48%] flex-col rounded-md border border-line px-3 py-2 text-sm hover:bg-raised">
              <span className="text-xs text-muted">← <T k="learn.prev" /></span>
              <span className="leading-snug">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={`/learn/${next.slug}`} className="flex max-w-[48%] flex-col items-end rounded-md border border-line px-3 py-2 text-right text-sm hover:bg-raised">
              <span className="text-xs text-muted"><T k="learn.next" /> →</span>
              <span className="leading-snug">{next.title}</span>
            </Link>
          ) : null}
        </nav>
      </div>
    </article>
  );
}
