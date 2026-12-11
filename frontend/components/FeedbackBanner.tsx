"use client";

export type Feedback = {
  kind: "success" | "error";
  text: string;
  action?: { label: string; run: () => void | Promise<void> };
};

export function FeedbackBanner({ feedback, onDismiss }: { feedback: Feedback; onDismiss: () => void }) {
  const isError = feedback.kind === "error";
  return (
    <div role={isError ? "alert" : "status"} className={`feedback-banner ${isError ? "feedback-error" : "feedback-success"}`}>
      <span className="feedback-symbol" aria-hidden="true">{isError ? "!" : "✓"}</span>
      <span className="feedback-text">{feedback.text}</span>
      {feedback.action && (
        <button
          type="button"
          className="feedback-action"
          onClick={() => {
            const action = feedback.action;
            onDismiss();
            void action?.run();
          }}
        >
          {feedback.action.label}
        </button>
      )}
      <button type="button" className="feedback-dismiss" onClick={onDismiss} aria-label="Cerrar aviso">×</button>
    </div>
  );
}
