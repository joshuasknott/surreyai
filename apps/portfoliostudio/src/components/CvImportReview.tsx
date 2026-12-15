import { useEffect, useRef, useState } from "react";
import {
  extractStudentProfile,
  studentCategories,
  type CvImportReview,
  type StudentCategory,
  type StudentProfile,
} from "../../shared/student";
import { mergeCvImport } from "../../shared/student-review";
import { newId } from "../../shared/portfolio";
import { Modal } from "./ui";
import "./CvImportReview.css";

const labels: Record<StudentCategory, string> = {
  education: "Education",
  experience: "Experience",
  projects: "Projects",
  volunteering: "Volunteering",
  skills: "Skills",
  interests: "Interests",
  achievements: "Achievements",
};

export function CvImportSummary({
  review,
  value,
  onChange,
  onReviewChange,
  disabled,
}: {
  review: CvImportReview;
  value: StudentProfile;
  onChange: (value: StudentProfile) => void;
  onReviewChange: (review: CvImportReview) => void;
  disabled?: boolean;
}) {
  const [destinations, setDestinations] = useState<
    Record<string, StudentCategory>
  >({});
  const [error, setError] = useState("");
  const reviewNode = useRef<HTMLDetailsElement>(null);
  const [focusReview, setFocusReview] = useState(false);
  useEffect(() => {
    if (!focusReview) return;
    reviewNode.current
      ?.querySelector<HTMLElement>('select, input[type="checkbox"]')
      ?.focus();
    setFocusReview(false);
  }, [focusReview, review.unclassified.length]);
  const resolve = (id: string, include: boolean) => {
    const source = review.unclassified.find((entry) => entry.id === id);
    if (!source) return;
    if (include) {
      const category = destinations[id] || "achievements";
      const extracted = extractStudentProfile(
        `${labels[category]}\n${source.text}`,
      );
      if (
        extracted.warnings.some((warning) =>
          /truncated|limited to/i.test(warning),
        )
      ) {
        setError(
          "This section is too long to add in one step. Split it into smaller entries using Add a section; its full source is kept here.",
        );
        return;
      }
      const entries = extracted.profile[category].map((entry) => ({
        ...entry,
        id: newId("student-entry"),
      }));
      if (!entries.length) {
        setError(
          "This text needs a manual entry. Use Add a section below; the source remains available here.",
        );
        return;
      }
      if (value[category].length + entries.length > 40) {
        setError(
          `${labels[category]} can have up to 40 entries. Make room before adding this section.`,
        );
        return;
      }
      onChange({ ...value, [category]: [...value[category], ...entries] });
      review = {
        ...review,
        sources: {
          ...review.sources,
          ...Object.fromEntries(
            entries.map((entry) => [entry.id, source.text]),
          ),
        },
      };
    }
    const unclassified = review.unclassified.filter((entry) => entry.id !== id);
    onReviewChange({ ...review, unclassified, needsReview: true });
    setFocusReview(true);
    setError("");
  };
  return (
    <details
      className="review-import-coverage"
      ref={reviewNode}
      open={review.needsReview ? true : undefined}
    >
      <summary>
        Import review ·{" "}
        {studentCategories.reduce((total, key) => total + value[key].length, 0)}{" "}
        entries{review.needsReview ? " · check flagged details" : ""}
      </summary>
      <dl className="review-import-counts">
        {studentCategories.map((key) => (
          <div key={key}>
            <dt>{labels[key]}</dt>
            <dd>{value[key].length}</dd>
          </div>
        ))}
      </dl>
      <p className="help-text">
        Check names, dates and links. Open Source and actions on an entry to
        compare it with the imported text, move it or split it.
      </p>
      {review.unclassified.map((entry) => (
        <section
          className="review-unclassified"
          key={entry.id}
          aria-label={`Unclassified: ${entry.heading}`}
        >
          <h3>{entry.heading}</h3>
          <p>
            This section needs a category before it can appear on your website.
          </p>
          <pre tabIndex={0}>{entry.text || entry.heading}</pre>
          <label>
            Category for {entry.heading}
            <select
              disabled={disabled}
              value={destinations[entry.id] || "achievements"}
              onChange={(event) =>
                setDestinations((current) => ({
                  ...current,
                  [entry.id]: event.target.value as StudentCategory,
                }))
              }
            >
              {studentCategories.map((key) => (
                <option key={key} value={key}>
                  {labels[key]}
                </option>
              ))}
            </select>
          </label>
          <div className="review-import-actions">
            <button
              type="button"
              className="button secondary small"
              disabled={disabled}
              onClick={() => resolve(entry.id, true)}
            >
              Add this section
            </button>
            <button
              type="button"
              className="text-button"
              disabled={disabled}
              onClick={() => resolve(entry.id, false)}
            >
              Leave this section out
            </button>
          </div>
        </section>
      ))}
      {error && <p role="alert">{error}</p>}
      {review.needsReview && review.unclassified.length === 0 && (
        <label className="checkbox-label review-import-choice">
          <input
            type="checkbox"
            onChange={(event) => {
              if (event.target.checked)
                onReviewChange({ ...review, needsReview: false });
            }}
          />
          I’ve checked these details against my CV
        </label>
      )}
    </details>
  );
}

export function CvImportChanges({
  result,
  incoming,
  onApply,
  onClose,
  embedded = false,
}: {
  result: ReturnType<typeof mergeCvImport>;
  incoming: StudentProfile;
  onApply: (profile: StudentProfile) => void;
  onClose: () => void;
  embedded?: boolean;
}) {
  const [replace, setReplace] = useState(false);
  const content = (
    <>
      <p>
        Your edited fields are kept by default. Review the differences before
        applying the refreshed CV.
      </p>
      <div className="review-import-diff">
        {result.preserved.map((edit, index) => (
          <section key={`${edit.label}-${index}`}>
            <h3>{edit.label}</h3>
            <div>
              <p>
                <strong>Your current value</strong>
                <br />
                {edit.current || "Empty"}
              </p>
              <p>
                <strong>Imported value</strong>
                <br />
                {edit.incoming || "Empty"}
              </p>
            </div>
          </section>
        ))}
      </div>
      {result.changes.length > 0 && (
        <details>
          <summary>Other imported updates ({result.changes.length})</summary>
          <ul>
            {result.changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
        </details>
      )}
      <label className="checkbox-label review-import-choice">
        <input
          type="checkbox"
          checked={replace}
          onChange={(event) => setReplace(event.target.checked)}
        />
        Replace my edited fields with the imported values instead
      </label>
      <div className="review-import-actions">
        <button type="button" className="button secondary" onClick={onClose}>
          Keep current details
        </button>
        <button
          type="button"
          className="button primary"
          onClick={() =>
            onApply(
              replace
                ? { ...incoming, photo: result.profile.photo }
                : result.profile,
            )
          }
        >
          Apply imported changes
        </button>
      </div>
    </>
  );
  return embedded ? (
    content
  ) : (
    <Modal title="Review imported changes" wide onClose={onClose}>
      {content}
    </Modal>
  );
}
