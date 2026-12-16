import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuizRunner, type QuizItem } from "@/components/learn/quiz-runner";
import { BackLink } from "@/components/learn/lesson-body";
import { T } from "@/components/t";
import { pageMeta } from "@/lib/seo";
import { LEVELS, QUIZZES, levelBySlug } from "@/lib/learn/curriculum";

export const dynamicParams = false;

export function generateStaticParams() {
  return LEVELS.map((l) => ({ level: l.slug }));
}

export async function generateMetadata(props: PageProps<"/learn/quiz/[level]">): Promise<Metadata> {
  const { level } = await props.params;
  const found = levelBySlug(level);
  return found ? pageMeta({ title: `Quiz: ${found.title}`, description: `Five questions to check what you learned in "${found.title}".`, path: `/learn/quiz/${found.slug}`, index: false }) : {};
}

export default async function LevelQuizPage(props: PageProps<"/learn/quiz/[level]">) {
  const { level: slug } = await props.params;
  const level = levelBySlug(slug);
  if (!level) notFound();
  const items: QuizItem[] = QUIZZES[level.id].map((q, i) => ({ id: `${level.id}-${i}`, prompt: q.q, options: q.options, answer: q.answer, why: q.why }));
  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 sm:px-5 sm:pt-12">
      <BackLink href="/learn">
        <T k="learn.backToCourse" />
      </BackLink>
      <p className="mt-6 text-[13px] font-medium text-amber">
        <T k="learn.levelN" vars={{ n: level.id }} /> · {level.title}
      </p>
      <h1 className="mb-6 mt-1 text-3xl font-semibold tracking-tight">
        <T k="learn.quiz.title" />
      </h1>
      <QuizRunner items={items} quizKey={`level-${level.id}`} backHref="/learn" />
    </div>
  );
}
