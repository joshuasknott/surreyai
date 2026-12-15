import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Camera, Plus, X } from "@phosphor-icons/react";
import {
  studentCategories,
  studentEntrySchema,
  type StudentProfile,
} from "../../shared/student";
import { newId } from "../../shared/portfolio";
import { readImage } from "../lib/import";
import { message } from "../lib/api";
import { Modal } from "./ui";
import { StudentDetails } from "./StudentDetails";
import "./StudentReview.css";

type Category = (typeof studentCategories)[number];
const labels: Record<Category, string> = {
  education: "Education",
  experience: "Experience",
  projects: "Projects",
  volunteering: "Volunteering",
  skills: "Skills",
  interests: "Interests",
  achievements: "Achievements",
};
type Props = {
  value: StudentProfile;
  onChange: Dispatch<SetStateAction<StudentProfile>>;
  disabled?: boolean;
  onBusyChange: (busy: boolean) => void;
  importSources?: Record<string, string>;
};

function ContactDetails({
  value,
  onChange,
  disabled,
}: Omit<Props, "onBusyChange">) {
  return (
    <section
      className="review-section review-contact"
      aria-labelledby="review-contact-title"
    >
      <div className="review-section-heading">
        <h2 id="review-contact-title">Contact & links</h2>
      </div>
      <div className="review-edit-dialog">
        <p className="help-text">
          Choose how people can find you. All of these are optional.
        </p>
        <div className="student-details-two-up">
          <label>
            <span>
              Location <span className="optional">optional</span>
            </span>
            <input
              disabled={disabled}
              value={value.location}
              maxLength={120}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  location: event.target.value,
                }))
              }
            />
          </label>
          <label>
            <span>
              Email <span className="optional">optional</span>
            </span>
            <input
              disabled={disabled}
              type="email"
              autoComplete="email"
              value={value.email}
              maxLength={254}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  email: event.target.value,
                }))
              }
            />
          </label>
        </div>
        <StudentDetails
          value={value}
          onChange={onChange}
          showProfile={false}
          disabled={disabled}
          categories={[]}
          expanded
        />
      </div>
    </section>
  );
}

export function StudentReview({
  value,
  onChange,
  disabled = false,
  onBusyChange,
  importSources,
}: Props) {
  const photoInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const addMenu = useRef<HTMLDetailsElement>(null);
  const [editing, setEditing] = useState<Category | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [destinations, setDestinations] = useState<Record<string, Category>>(
    {},
  );
  const entryNodes = useRef(new Map<string, HTMLElement>());
  const [movedEntry, setMovedEntry] = useState<string | null>(null);
  useEffect(() => {
    if (!movedEntry) return;
    const node = entryNodes.current.get(movedEntry);
    const target =
      node instanceof HTMLInputElement
        ? node
        : node?.querySelector<HTMLElement>("h3");
    target?.focus();
    target?.scrollIntoView({ block: "nearest", behavior: "auto" });
    setMovedEntry(null);
  }, [movedEntry, value]);
  const [split, setSplit] = useState<{
    category: Category;
    id: string;
    title: string;
    description: string;
    nextTitle: string;
    nextDescription: string;
  } | null>(null);
  const set = (key: "name" | "headline" | "bio" | "photo", next: string) =>
    onChange((current) => ({ ...current, [key]: next }));
  const choosePhoto = async (file?: File) => {
    if (!file || photoBusy || disabled) return;
    setPhotoBusy(true);
    onBusyChange(true);
    setPhotoError("");
    try {
      set("photo", await readImage(file));
    } catch (error) {
      setPhotoError(message(error));
    } finally {
      setPhotoBusy(false);
      onBusyChange(false);
    }
  };
  const addEntry = (category: Category) => {
    onChange((current) =>
      current[category].length >= 40
        ? current
        : {
            ...current,
            [category]: [
              ...current[category],
              studentEntrySchema.parse({
                id: newId("student-entry"),
                title: "",
              }),
            ],
          },
    );
  };
  const visible = studentCategories.filter(
    (category) => value[category].length > 0,
  );
  return (
    <div className="student-review">
      <section
        className="review-section review-profile"
        aria-labelledby="review-profile-title"
      >
        <div className="review-section-heading">
          <h2 id="review-profile-title">Profile</h2>
          <button
            className="review-edit"
            disabled={disabled}
            onClick={() => nameInput.current?.focus()}
          >
            Edit<span className="sr-only"> profile</span>
          </button>
        </div>
        <div className="review-profile-grid">
          <div className="review-photo" aria-busy={photoBusy}>
            <button
              className={`review-photo-picker ${value.photo ? "has-photo" : ""}`}
              type="button"
              aria-label={
                value.photo ? "Replace profile photo" : "Upload profile photo"
              }
              disabled={disabled || photoBusy}
              onClick={() => photoInput.current?.click()}
            >
              {value.photo ? (
                <img src={value.photo} alt="Your profile photo" />
              ) : (
                <Camera size={30} />
              )}
            </button>
            <button
              className="review-photo-label"
              disabled={disabled || photoBusy}
              onClick={() => photoInput.current?.click()}
            >
              {photoBusy
                ? "Preparing photo…"
                : value.photo
                  ? "Replace photo"
                  : "Upload photo"}
            </button>
            {!value.photo && <span className="optional">Optional</span>}
            <input
              ref={photoInput}
              hidden
              type="file"
              aria-label="Profile photo optional"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onClick={(event) => {
                event.currentTarget.value = "";
              }}
              onChange={(event) => void choosePhoto(event.target.files?.[0])}
            />
            {value.photo && (
              <button
                className="review-photo-label"
                disabled={disabled || photoBusy}
                onClick={() => {
                  set("photo", "");
                  if (photoInput.current) photoInput.current.value = "";
                }}
              >
                Remove photo
              </button>
            )}
            {photoError && (
              <p className="student-photo-error" role="alert">
                {photoError}
              </p>
            )}
          </div>
          <div className="review-profile-fields">
            <label>
              Name
              <input
                ref={nameInput}
                aria-label="Your name"
                autoComplete="name"
                value={value.name}
                maxLength={120}
                placeholder="e.g. Amina Patel"
                disabled={disabled}
                onChange={(event) => set("name", event.target.value)}
              />
            </label>
            <label>
              Headline
              <textarea
                aria-label="Headline"
                value={value.headline}
                maxLength={240}
                rows={1}
                disabled={disabled}
                placeholder="e.g. Computer science student & creative developer"
                onChange={(event) => set("headline", event.target.value)}
              />
            </label>
            <label>
              About
              <textarea
                aria-label="About you optional"
                value={value.bio}
                maxLength={6000}
                rows={3}
                disabled={disabled}
                placeholder="Your interests, what you are working on, and where you want to go."
                onChange={(event) => set("bio", event.target.value)}
              />
            </label>
          </div>
        </div>
      </section>
      {visible.map((category) => (
        <section
          key={category}
          className="review-section"
          data-category={category}
          aria-labelledby={`review-${category}-title`}
        >
          <div className="review-section-heading">
            <h2 id={`review-${category}-title`}>{labels[category]}</h2>
            {category !== "skills" && (
              <button
                className="review-edit"
                disabled={disabled}
                aria-label={`Edit ${labels[category].toLowerCase()}`}
                onClick={() => setEditing(category)}
              >
                Edit
              </button>
            )}
          </div>
          {category === "skills" ? (
            <>
              <div className="review-skills">
                {value.skills.map((entry) => (
                  <div className="review-skill" key={entry.id}>
                    <input
                      aria-label="Skill title"
                      ref={(node) => {
                        if (node) entryNodes.current.set(entry.id, node);
                        else entryNodes.current.delete(entry.id);
                      }}
                      style={{
                        width: `${Math.min(40, Math.max(12, entry.title.length + 4))}ch`,
                      }}
                      value={entry.title}
                      maxLength={240}
                      placeholder="Skill"
                      disabled={disabled}
                      onChange={(event) =>
                        onChange((current) => ({
                          ...current,
                          skills: current.skills.map((item) =>
                            item.id === entry.id
                              ? { ...item, title: event.target.value }
                              : item,
                          ),
                        }))
                      }
                    />
                    <button
                      className="icon-button"
                      aria-label={`Remove ${entry.title || "skill"}`}
                      disabled={disabled}
                      onClick={() =>
                        onChange((current) => ({
                          ...current,
                          skills: current.skills.filter(
                            (item) => item.id !== entry.id,
                          ),
                        }))
                      }
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="review-add"
                disabled={disabled || value.skills.length >= 40}
                onClick={() => addEntry("skills")}
              >
                <Plus /> Add skill
              </button>
            </>
          ) : (
            <div className="review-entries">
              {value[category].map((entry) => (
                <article
                  className="review-entry"
                  key={entry.id}
                  ref={(node) => {
                    if (node) entryNodes.current.set(entry.id, node);
                    else entryNodes.current.delete(entry.id);
                  }}
                >
                  <h3 tabIndex={-1}>{entry.title || "Untitled entry"}</h3>
                  {(entry.subtitle || entry.date) && (
                    <p className="review-entry-meta">
                      {[entry.subtitle, entry.date].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {entry.description && (
                    <p className="review-entry-description">
                      {entry.description}
                    </p>
                  )}
                  {entry.url && (
                    <a
                      className="review-entry-link"
                      href={entry.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View link
                    </a>
                  )}
                  {entry.tags.length > 0 && (
                    <p className="review-entry-meta">
                      {entry.tags.join(" · ")}
                    </p>
                  )}
                  {importSources?.[entry.id] && (
                    <details className="review-entry-source">
                      <summary>Source and actions</summary>
                      <pre tabIndex={0}>{importSources[entry.id]}</pre>
                      <label>
                        Move {entry.title || "entry"} to
                        <select
                          disabled={disabled}
                          value={destinations[entry.id] || category}
                          onChange={(event) =>
                            setDestinations((current) => ({
                              ...current,
                              [entry.id]: event.target.value as Category,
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
                          className="text-button"
                          disabled={
                            disabled ||
                            !destinations[entry.id] ||
                            destinations[entry.id] === category ||
                            value[destinations[entry.id]].length >= 40
                          }
                          onClick={() => {
                            const target = destinations[entry.id];
                            if (!target || target === category) return;
                            onChange((current) => ({
                              ...current,
                              [category]: current[category].filter(
                                (item) => item.id !== entry.id,
                              ),
                              [target]: [...current[target], entry],
                            }));
                            setMovedEntry(entry.id);
                          }}
                        >
                          Move entry
                        </button>
                        <button
                          type="button"
                          className="text-button"
                          disabled={disabled || value[category].length >= 40}
                          onClick={() =>
                            setSplit({
                              category,
                              id: entry.id,
                              title: entry.title,
                              description: entry.description,
                              nextTitle: "",
                              nextDescription: "",
                            })
                          }
                        >
                          Split entry
                        </button>
                      </div>
                    </details>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ))}
      <ContactDetails value={value} onChange={onChange} disabled={disabled} />
      <details className="review-add-section" ref={addMenu}>
        <summary>
          <Plus /> Add a section
        </summary>
        <div className="review-add-options">
          {studentCategories.map((category) => (
            <button
              key={category}
              type="button"
              disabled={disabled}
              onClick={() => {
                if (addMenu.current) addMenu.current.open = false;
                if (category === "skills") {
                  addEntry(category);
                  return;
                }
                if (!value[category].length) addEntry(category);
                setEditing(category);
              }}
            >
              {labels[category]}
            </button>
          ))}
        </div>
      </details>
      {split && (
        <Modal title="Split entry" wide onClose={() => setSplit(null)}>
          <p>
            Divide the writing between two entries. The first keeps its date,
            links and other details; you can edit the new entry’s details
            afterwards.
          </p>
          <div className="student-details-two-up">
            <section>
              <h3>First entry</h3>
              <label>
                First entry title
                <input
                  value={split.title}
                  maxLength={240}
                  onChange={(event) =>
                    setSplit({ ...split, title: event.target.value })
                  }
                />
              </label>
              <label>
                First entry description
                <textarea
                  rows={7}
                  value={split.description}
                  maxLength={4000}
                  onChange={(event) =>
                    setSplit({ ...split, description: event.target.value })
                  }
                />
              </label>
            </section>
            <section>
              <h3>New entry</h3>
              <label>
                New entry title
                <input
                  value={split.nextTitle}
                  maxLength={240}
                  onChange={(event) =>
                    setSplit({ ...split, nextTitle: event.target.value })
                  }
                />
              </label>
              <label>
                New entry description
                <textarea
                  rows={7}
                  value={split.nextDescription}
                  maxLength={4000}
                  onChange={(event) =>
                    setSplit({ ...split, nextDescription: event.target.value })
                  }
                />
              </label>
            </section>
          </div>
          <div className="review-import-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setSplit(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button primary"
              disabled={!split.title.trim() || !split.nextTitle.trim()}
              onClick={() => {
                onChange((current) => ({
                  ...current,
                  [split.category]: current[split.category].flatMap((entry) =>
                    entry.id === split.id
                      ? [
                          {
                            ...entry,
                            title: split.title.trim(),
                            description: split.description,
                          },
                          studentEntrySchema.parse({
                            id: newId("student-entry"),
                            title: split.nextTitle.trim(),
                            description: split.nextDescription,
                          }),
                        ]
                      : [entry],
                  ),
                }));
                setSplit(null);
              }}
            >
              Save two entries
            </button>
          </div>
        </Modal>
      )}
      {editing && (
        <Modal
          title={`Edit ${labels[editing].toLowerCase()}`}
          onClose={() => setEditing(null)}
          wide
        >
          <div className="review-edit-dialog">
            <StudentDetails
              value={value}
              onChange={onChange}
              showProfile={false}
              showLinks={false}
              categories={[editing]}
              expanded
            />
            <button
              className="button primary review-done"
              onClick={() => setEditing(null)}
            >
              Done
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
