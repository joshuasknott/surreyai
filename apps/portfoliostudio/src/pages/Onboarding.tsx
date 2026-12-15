import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  Sparkle,
  UploadSimple,
  Circle,
} from "@phosphor-icons/react";
import { Brand, Notice, Modal } from "../components/ui";
import { AiProviderChoice } from "../components/AiProviderChoice";
import { normalizeAiChoice, type AiChoice } from "../lib/ai-choice";
import { StudentReview } from "../components/StudentReview";
import { DesignGallery } from "./Designs";
import {
  createStudentCanvas,
  createPersonalizedPortfolio,
} from "../data/personalize";
import {
  createDraft,
  api,
  message,
  removeDraft,
  saveDraftToAccount,
  retainedDraftNotice,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { readCvWithReview } from "../lib/import";
import { CvImportChanges, CvImportSummary } from "../components/CvImportReview";
import { mergeCvImport } from "../../shared/student-review";
import {
  extractStudentProfile,
  deduplicateProfileLinks,
  studentProfileSchema,
  cvImportReviewSchema,
  type CvImportReview,
  type StudentProfile,
} from "../../shared/student";
import {
  entryIntentFromParams,
  matchesEntryIntent,
  normalizeStoredEntryIntent,
  type OnboardingEntryIntent,
} from "../lib/onboarding-session";
import type { PortfolioDocument } from "../../shared/portfolio";
import "./onboarding.css";
const onboardingStorageKey = "portfolio-studio:onboarding:v1";
const legacyDesignAliases: Record<string, string> = {
  cobalt: "cobalt-v2",
  form: "open-studio",
  fieldnotes: "field-notes",
  signal: "signal-v2",
  studio: "open-studio",
  bloom: "field-notes",
  frame: "offset",
  archive: "ledger",
  patch: "open-studio",
  current: "field-notes",
};
function normalizeDesignId(value: string): string {
  const id = value.trim().toLowerCase();
  return legacyDesignAliases[id] || id || "studio-margin-v1";
}
type OnboardingSnapshot = {
  version: 1;
  entryIntent: OnboardingEntryIntent;
  step: number;
  aiChoice?: AiChoice | null;
  manual: boolean;
  name: string;
  headline: string;
  bio: string;
  workedOn: string;
  cv: string;
  filename: string;
  design: string;
  scratch: boolean;
  prompt: string;
  student?: StudentProfile;
  importedProfile?: StudentProfile;
  review?: CvImportReview;
  warnings?: string[];
};
function boundedString(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}
function readOnboardingSnapshot(): OnboardingSnapshot | null {
  try {
    const raw = sessionStorage.getItem(onboardingStorageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<OnboardingSnapshot>;
    if (!value || typeof value !== "object" || value.version !== 1) return null;
    const student = studentProfileSchema.safeParse(value.student);
    const imported = studentProfileSchema.safeParse(value.importedProfile);
    const review = cvImportReviewSchema.safeParse(value.review);
    return {
      version: 1,
      entryIntent: normalizeStoredEntryIntent(value.entryIntent),
      step: value.step === 2 ? 2 : value.step === 1 ? 1 : 0,
      aiChoice: normalizeAiChoice(value.aiChoice),
      manual: value.manual === true,
      name: boundedString(value.name, 120),
      headline: boundedString(value.headline, 240),
      bio: boundedString(value.bio, 6000),
      workedOn: boundedString(value.workedOn, 240),
      cv: boundedString(value.cv, 40_000),
      filename: boundedString(value.filename, 240),
      design: normalizeDesignId(boundedString(value.design, 80)),
      scratch: value.scratch === true,
      prompt: boundedString(value.prompt, 8000),
      importedProfile: imported.success ? imported.data : undefined,
      review: review.success ? review.data : undefined,
      warnings: Array.isArray(value.warnings)
        ? value.warnings
            .filter((item): item is string => typeof item === "string")
            .slice(0, 20)
            .map((item) => item.slice(0, 500))
        : [],
      student: student.success
        ? {
            ...student.data,
            links: deduplicateProfileLinks(student.data.links),
          }
        : undefined,
    };
  } catch {
    return null;
  }
}
export function Onboarding() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [restored] = useState(readOnboardingSnapshot);
  const entryIntent = entryIntentFromParams(params);
  const canRestore = restored
    ? matchesEntryIntent(entryIntent, restored.entryIntent)
    : false;
  const resume = canRestore ? restored : null;
  const snapshotIntent =
    entryIntent === "default"
      ? (restored?.entryIntent ?? entryIntent)
      : entryIntent;
  const [step, setStep] = useState(resume?.step || 0);
  const [aiChoice, setAiChoice] = useState<AiChoice | null>(
    resume?.aiChoice || null,
  );
  const [providerBusy, setProviderBusy] = useState(false);
  const [manual, setManual] = useState(resume?.manual || false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [student, setStudent] = useState<StudentProfile>(
    () =>
      resume?.student ||
      studentProfileSchema.parse({
        version: 1,
        name: resume?.name || "",
        headline: resume?.headline || "",
        bio: resume?.bio || "",
        projects: resume?.workedOn
          ? [
              {
                id: "onboarding-work",
                title: resume.workedOn,
                subtitle: "",
                description: "",
                image: "",
                imageAlt: "",
                url: "",
                tags: [],
                date: "",
              },
            ]
          : [],
      }),
  );
  const [cv, setCv] = useState(resume?.cv || "");
  const [filename, setFilename] = useState(resume?.filename || "");
  const [design, setDesign] = useState(
    normalizeDesignId(
      params.get("design") || resume?.design || "studio-margin-v1",
    ),
  );
  const [scratch, setScratch] = useState(
    entryIntent === "scratch" ||
      (entryIntent === "default" && resume?.scratch === true),
  );
  const [prompt, setPrompt] = useState(resume?.prompt || "");
  const [warnings, setWarnings] = useState<string[]>(resume?.warnings || []);
  const [importedProfile, setImportedProfile] = useState<
    StudentProfile | undefined
  >(
    () =>
      resume?.importedProfile ||
      (resume?.cv ? extractStudentProfile(resume.cv).profile : undefined),
  );
  const [review, setReview] = useState<CvImportReview | undefined>(
    () =>
      resume?.review ||
      (resume?.cv ? extractStudentProfile(resume.cv).review : undefined),
  );
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pendingImport, setPendingImport] = useState<{
    extraction: ReturnType<typeof extractStudentProfile>;
    text: string;
    filename: string;
    merged: ReturnType<typeof mergeCvImport>;
    warnings: string[];
  } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  useEffect(() => {
    try {
      sessionStorage.setItem(
        onboardingStorageKey,
        JSON.stringify({
          version: 1,
          entryIntent: snapshotIntent,
          step,
          aiChoice,
          manual,
          name: student.name,
          headline: student.headline,
          bio: student.bio,
          workedOn: student.projects[0]?.title || "",
          cv,
          filename,
          design,
          scratch,
          prompt,
          student,
          importedProfile,
          review,
          warnings,
        } satisfies OnboardingSnapshot),
      );
    } catch {
      /* Private browsing or a full session store can reject optional recovery. */
    }
  }, [
    step,
    aiChoice,
    manual,
    student,
    cv,
    filename,
    design,
    snapshotIntent,
    scratch,
    prompt,
    importedProfile,
    review,
    warnings,
  ]);
  const commitImport = (
    extraction: ReturnType<typeof extractStudentProfile>,
    text: string,
    nextFilename: string,
    nextProfile: StudentProfile,
    readWarnings: string[] = [],
  ) => {
    setStudent((current) => ({ ...nextProfile, photo: current.photo }));
    setImportedProfile(extraction.profile);
    setReview({
      ...extraction.review,
      needsReview: extraction.review.needsReview || readWarnings.length > 0,
    });
    setWarnings([...new Set([...readWarnings, ...extraction.warnings])]);
    setCv(text);
    setFilename(nextFilename);
    setManual(true);
    setError("");
    setImportMessage(
      "Details updated from the imported text. Review the fields before continuing.",
    );
    setPendingImport(null);
    setPasteOpen(false);
  };
  const offerImport = (
    extraction: ReturnType<typeof extractStudentProfile>,
    text: string,
    nextFilename: string,
    readWarnings: string[] = [],
  ) => {
    const merged = mergeCvImport(student, importedProfile, extraction.profile);
    if (merged.preserved.length) {
      setPasteOpen(false);
      setPendingImport({
        extraction,
        text,
        filename: nextFilename,
        merged,
        warnings: readWarnings,
      });
    } else
      commitImport(
        extraction,
        text,
        nextFilename,
        merged.profile,
        readWarnings,
      );
  };
  const startAgain = () => {
    try {
      sessionStorage.removeItem(onboardingStorageKey);
    } catch {
      /* best effort */
    }
    window.location.assign("/new");
  };
  const upload = async (file?: File) => {
    if (!file || busy || aiBusy || photoBusy) return;
    setBusy(true);
    setError("");
    try {
      const result = await readCvWithReview(file);
      offerImport(
        extractStudentProfile(result.text),
        result.text,
        file.name,
        result.warnings,
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const reapplyCv = () => {
    if (!cv.trim() || busy || aiBusy || photoBusy) return;
    try {
      offerImport(extractStudentProfile(cv), cv, filename);
    } catch (error) {
      setError(message(error));
    }
  };
  const improveWithAi = async () => {
    if (!cv.trim()) return;
    if (!user) {
      navigate("/auth?next=/new");
      return;
    }
    setAiBusy(true);
    setError("");
    try {
      const result = await api<{
        profile: StudentProfile;
        warnings?: string[];
        method: "ai";
      }>("/ai/extract-cv", {
        method: "POST",
        body: JSON.stringify({ text: cv }),
      });
      const parsed = studentProfileSchema.safeParse(result.profile);
      if (!parsed.success)
        throw new Error(
          "The AI returned details that need a little more review.",
        );
      const local = extractStudentProfile(cv);
      offerImport(
        {
          ...local,
          profile: parsed.data,
          warnings: result.warnings || [],
          review: { ...local.review, needsReview: true },
        },
        cv,
        filename,
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setAiBusy(false);
    }
  };
  const finish = async (mode: AiChoice["mode"]) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const normalizedStudent = studentProfileSchema.parse({
        ...student,
        name: student.name.trim() || "Your name",
        headline: student.headline.trim(),
      });
      let document: PortfolioDocument = scratch
        ? createStudentCanvas(normalizedStudent)
        : createPersonalizedPortfolio(design, normalizedStudent);
      document = {
        ...document,
        student: normalizedStudent,
        profile: {
          ...document.profile,
          name: normalizedStudent.name,
          headline: normalizedStudent.headline,
          bio: normalizedStudent.bio,
          location: normalizedStudent.location,
          email: normalizedStudent.email,
          photo: normalizedStudent.photo,
          links: normalizedStudent.links,
        },
        seo: {
          title: [normalizedStudent.name, normalizedStudent.headline]
            .filter(Boolean)
            .join(" — ")
            .slice(0, 160),
          description: normalizedStudent.bio.slice(0, 400),
        },
      };
      const project = createDraft(document, mode);
      const brief = cv || (scratch && prompt);
      if (brief) {
        try {
          sessionStorage.setItem(
            `portfolio-studio:brief:${project.id}`,
            JSON.stringify({
              cv,
              prompt: scratch ? prompt : "",
              pending: true,
            }),
          );
        } catch {
          // Do not leave a duplicate draft behind when optional session storage is full.
          try {
            removeDraft(project.id);
          } catch {
            /* best effort cleanup */
          }
          throw new Error(
            "Your browser could not save the private creation notes. Please free some session storage and try again.",
          );
        }
      }
      const saved = await saveDraftToAccount(project);
      try {
        sessionStorage.removeItem(onboardingStorageKey);
      } catch {
        /* best effort */
      }
      navigate(`/editor/${saved.project.id}`, {
        state: {
          migrationNotice: saved.draftRetained ? retainedDraftNotice : "",
        },
      });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="onboarding-shell">
      <header className="app-header review-header">
        <Brand />
        <nav aria-label="Portfolio progress" className="review-progress">
          {["Details", "Design", "AI provider", "Personalise", "Publish"].map(
            (label, index) => (
              <button
                key={label}
                aria-current={step === index ? "step" : undefined}
                disabled={
                  index > 2 ||
                  providerBusy ||
                  (index > 0 && (!manual || !student.name.trim())) ||
                  busy ||
                  aiBusy ||
                  photoBusy
                }
                onClick={() => {
                  setError("");
                  setStep(index);
                  window.scrollTo(0, 0);
                }}
              >
                {step === index && <Circle size={10} weight="fill" />}
                {label}
              </button>
            ),
          )}
        </nav>
        <span className="review-step-count">Step {step + 1} of 5</span>
      </header>
      <main
        className={`onboarding onboarding-simple onboarding-redesign ${step === 2 ? "onboarding-provider" : ""} ${step === 1 && !scratch ? "onboarding-gallery" : ""}`}
      >
        <div className="onboarding-heading">
          <h1>
            {step === 0
              ? manual
                ? "A little about you."
                : "Start with your CV."
              : step === 1
                ? "Choose a starting point."
                : "Choose your AI provider."}
          </h1>
          <p>
            {
              [
                cv
                  ? "We’ve filled this in from your CV. Review and adjust anything below."
                  : "Bring your CV, or add a few details. You can change everything later.",
                "Preview twelve designs with your CV, or start with a blank canvas.",
                "Choose what powers your portfolio assistant. You can change this later in Settings.",
              ][step]
            }
          </p>
        </div>
        {error && <Notice>{error}</Notice>}
        {step === 0 && (
          <div className="onboarding-form">
            {!manual ? (
              <>
                <button
                  className="upload-zone"
                  disabled={busy}
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void upload(e.dataTransfer.files[0]);
                  }}
                >
                  <UploadSimple size={30} />
                  <strong>
                    {busy ? "Reading your CV…" : "Drop your CV here"}
                  </strong>
                  <span>or choose a file</span>
                  <small>PDF, DOCX or TXT · up to 10 MB</small>
                </button>
                <button
                  className="text-button manual-option"
                  onClick={() => {
                    setError("");
                    setManual(true);
                  }}
                >
                  I’ll enter my details instead <ArrowRight />
                </button>
                <button
                  className="text-button manual-option"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPasteText(cv);
                    setPasteOpen(true);
                  }}
                >
                  Paste CV text
                </button>
                <p className="help-text">
                  English and common French section headings are supported.
                  Other sections are kept for review.
                </p>
                <p className="privacy-note">
                  Your original CV stays on your device. Review your details
                  before adding them to your website.
                </p>
              </>
            ) : (
              <>
                <div className="file-status">
                  {filename ? (
                    <>
                      <FileText />
                      <span>{filename}</span>
                      <Check />
                      <button
                        className="review-edit"
                        disabled={busy || aiBusy || photoBusy}
                        onClick={() => input.current?.click()}
                      >
                        Replace<span className="sr-only"> CV</span>
                      </button>
                    </>
                  ) : (
                    <span>
                      Start with the basics. You can add more in the editor.
                    </span>
                  )}
                </div>
                {warnings.length > 0 && (
                  <div className="student-import-warnings" role="status">
                    <strong>Worth checking</strong>
                    <ul>
                      {warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {review && (
                  <CvImportSummary
                    review={review}
                    value={student}
                    onChange={setStudent}
                    disabled={busy || aiBusy || photoBusy}
                    onReviewChange={(next) => {
                      setReview(next);
                      setWarnings((current) =>
                        current.filter(
                          (warning) =>
                            !warning.includes("needs a category") ||
                            next.unclassified.some((item) =>
                              warning.includes(item.heading),
                            ),
                        ),
                      );
                    }}
                  />
                )}
                <StudentReview
                  value={student}
                  onChange={setStudent}
                  disabled={busy || aiBusy}
                  onBusyChange={setPhotoBusy}
                  importSources={review?.sources}
                />
                {importMessage && (
                  <p className="help-text" role="status">
                    {importMessage}
                  </p>
                )}
                {cv && (
                  <details className="review-import-tools">
                    <summary>Review imported text</summary>
                    <textarea
                      aria-label="Imported CV text"
                      rows={7}
                      value={cv}
                      onChange={(e) => setCv(e.target.value)}
                    />
                    <p className="help-text">
                      This text stays on your device unless you choose to
                      improve the extraction with AI. Only include details you
                      want to share.
                    </p>
                    <button
                      className="button secondary small"
                      type="button"
                      disabled={!cv.trim() || busy || aiBusy || photoBusy}
                      onClick={reapplyCv}
                    >
                      Refresh details from CV
                    </button>
                    <p className="help-text">
                      Refreshes unchanged details and lets you review any
                      conflicts with your edits. Your profile photo is kept.
                    </p>
                    <button
                      className="text-button ai-extract-button"
                      type="button"
                      disabled={busy || aiBusy || photoBusy}
                      onClick={() => void improveWithAi()}
                    >
                      <Sparkle />
                      {aiBusy
                        ? "Improving extraction…"
                        : user
                          ? "Improve extraction with AI"
                          : "Sign in to improve with AI"}
                    </button>
                  </details>
                )}
                {!filename && (
                  <button
                    className="text-button"
                    disabled={busy || aiBusy || photoBusy}
                    onClick={() => input.current?.click()}
                  >
                    <UploadSimple />
                    {filename ? "Choose another CV" : "Upload a CV"}
                  </button>
                )}
                <button
                  className="text-button"
                  type="button"
                  disabled={busy || aiBusy || photoBusy}
                  onClick={() => {
                    setPasteText(cv);
                    setPasteOpen(true);
                  }}
                >
                  Paste CV text
                </button>
                {resume && (
                  <button
                    className="text-button review-reset"
                    onClick={startAgain}
                  >
                    Start again
                  </button>
                )}
              </>
            )}
            <input
              ref={input}
              type="file"
              accept=".pdf,.docx,.txt"
              hidden
              aria-label="Upload your CV"
              onChange={(e) => void upload(e.target.files?.[0])}
            />
          </div>
        )}
        {step === 1 && (
          <>
            <div className="creation-tabs">
              <button
                className={!scratch ? "active" : ""}
                onClick={() => setScratch(false)}
              >
                Start from a design
              </button>
              <button
                className={scratch ? "active" : ""}
                onClick={() => setScratch(true)}
              >
                <Sparkle />
                Create from scratch
              </button>
            </div>
            {scratch ? (
              <div className="onboarding-form">
                <label className="prompt-label">
                  What do you have in mind?
                  <textarea
                    rows={6}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    maxLength={8000}
                    placeholder="A clean, editorial portfolio for a design student. Big typography, warm colours and space for photography…"
                  />
                </label>
                <p className="help-text">
                  Start with an editable blank canvas. Your idea will be ready
                  to send to AI in the editor.
                </p>
              </div>
            ) : (
              <DesignGallery
                selected={design}
                student={student}
                needsReview={review?.needsReview}
                onChoose={(id) => setDesign(id)}
              />
            )}
          </>
        )}
        {step === 2 && (
          <AiProviderChoice
            value={aiChoice}
            onChange={setAiChoice}
            onComplete={finish}
            onBusyChange={setProviderBusy}
            onBack={() => {
              setError("");
              setStep(1);
              window.scrollTo(0, 0);
            }}
          />
        )}
        {step < 2 && (
          <div className="onboarding-bottom">
            <button
              className="text-button"
              onClick={() => {
                setError("");
                if (step) setStep(step - 1);
                else navigate("/");
              }}
            >
              <ArrowLeft />
              Back
            </button>
            <button
              className="button primary"
              disabled={
                busy ||
                aiBusy ||
                photoBusy ||
                (step === 0 && manual && !student.name.trim())
              }
              onClick={() => {
                setError("");
                if (step === 0 && !manual) {
                  setManual(true);
                  return;
                }
                if (step < 2) {
                  setStep(step + 1);
                  window.scrollTo(0, 0);
                }
              }}
            >
              {step === 1
                ? "Choose AI provider"
                : manual
                  ? "Choose a design"
                  : "Continue"}
              <ArrowRight />
            </button>
          </div>
        )}
      </main>
      {pasteOpen && (
        <Modal title="Paste CV text" wide onClose={() => setPasteOpen(false)}>
          <p>
            Paste the text in reading order. It stays on your device and goes
            through the same editable review.
          </p>
          <label>
            CV text
            <textarea
              rows={12}
              value={pasteText}
              maxLength={40000}
              onChange={(event) => setPasteText(event.target.value)}
            />
          </label>
          <div className="review-import-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setPasteOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button primary"
              disabled={!pasteText.trim()}
              onClick={() => {
                try {
                  offerImport(
                    extractStudentProfile(pasteText),
                    pasteText,
                    "Pasted CV text",
                  );
                } catch (error) {
                  setError(message(error));
                }
              }}
            >
              Autofill from text
            </button>
          </div>
        </Modal>
      )}
      {pendingImport && (
        <CvImportChanges
          result={pendingImport.merged}
          incoming={pendingImport.extraction.profile}
          onClose={() => setPendingImport(null)}
          onApply={(profile) =>
            commitImport(
              pendingImport.extraction,
              pendingImport.text,
              pendingImport.filename,
              profile,
              pendingImport.warnings,
            )
          }
        />
      )}
    </div>
  );
}
