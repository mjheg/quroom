import { Suspense } from "react";
import QuizCreator from "@/components/QuizCreator";

export default function CreatePage() {
  return (
    <Suspense>
      <QuizCreator />
    </Suspense>
  );
}
