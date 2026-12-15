import {
  useId,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { newId } from "../../shared/portfolio";
import {
  studentCategories,
  type StudentEntry,
  type StudentProfile,
} from "../../shared/student";
import { message, uploadImage } from "../lib/api";
import { readImage } from "../lib/import";
import "./StudentDetails.css";

type StudentDetailsProps = {
  value: StudentProfile;
  onChange: Dispatch<SetStateAction<StudentProfile>>;
  projectId?: string;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
  showProfile?: boolean;
  showLinks?: boolean;
  categories?: readonly (typeof studentCategories)[number][];
  expanded?: boolean;
};

const labels: Record<(typeof studentCategories)[number], string> = {
  education: "Education",
  experience: "Experience",
  projects: "Projects",
  volunteering: "Volunteering",
  skills: "Skills",
  interests: "Interests",
  achievements: "Achievements",
};

function blankEntry(): StudentEntry {
  return {
    id: newId("student-entry"),
    title: "",
    subtitle: "",
    description: "",
    image: "",
    imageAlt: "",
    url: "",
    tags: [],
    date: "",
  };
}

export function StudentDetails({
  value,
  onChange,
  projectId,
  disabled = false,
  onBusyChange,
  showProfile = true,
  showLinks = true,
  categories = studentCategories,
  expanded = false,
}: StudentDetailsProps) {
  const photoHelpId = useId();
  const photoInput = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [moveMessage, setMoveMessage] = useState("");
  const categoryRefs = useRef<
    Partial<
      Record<(typeof studentCategories)[number], HTMLDetailsElement | null>
    >
  >({});
  const set = <K extends keyof StudentProfile>(
    key: K,
    next: StudentProfile[K],
  ) => onChange((current) => ({ ...current, [key]: next }));
  const choosePhoto = async (file?: File) => {
    if (!file || photoBusy || disabled) return;
    setPhotoBusy(true);
    onBusyChange?.(true);
    setPhotoError("");
    try {
      const image = await readImage(file);
      const photo = projectId ? await uploadImage(projectId, image) : image;
      set("photo", photo);
    } catch (error) {
      setPhotoError(message(error));
    } finally {
      setPhotoBusy(false);
      onBusyChange?.(false);
    }
  };
  const updateEntry = (
    category: (typeof studentCategories)[number],
    id: string,
    patch: Partial<StudentEntry>,
  ) => {
    set(
      category,
      value[category].map((entry) =>
        entry.id === id ? { ...entry, ...patch } : entry,
      ),
    );
  };
  const addEntry = (category: (typeof studentCategories)[number]) =>
    set(category, [...value[category], blankEntry()]);
  const moveEntry = (
    from: (typeof studentCategories)[number],
    to: (typeof studentCategories)[number],
    entry: StudentEntry,
  ) => {
    if (from === to || value[to].length >= 40) return;
    onChange((current) => ({
      ...current,
      [from]: current[from].filter((item) => item.id !== entry.id),
      [to]: [...current[to], entry],
    }));
    setMoveMessage(`${entry.title || "Entry"} moved to ${labels[to]}.`);
    const destination = categoryRefs.current[to];
    if (destination) {
      destination.open = true;
      destination.querySelector("summary")?.focus();
    }
  };
  const removeEntry = (
    category: (typeof studentCategories)[number],
    id: string,
  ) =>
    set(
      category,
      value[category].filter((entry) => entry.id !== id),
    );

  return (
    <div className="student-details">
      {showProfile && (
        <div className="student-details-intro">
          <span className="eyebrow">REVIEW YOUR DETAILS</span>
          <p>
            Add or correct what feels useful, and leave sections empty if they
            do not belong on your portfolio. You can change everything later.
          </p>
        </div>
      )}

      {showProfile && (
        <div className="student-details-fields">
          <label>
            Your name
            <input
              autoComplete="name"
              value={value.name}
              onChange={(event) => set("name", event.target.value)}
              maxLength={120}
              placeholder="e.g. Amina Patel"
            />
          </label>
          <label>
            Headline
            <textarea
              aria-label="Headline"
              value={value.headline}
              rows={3}
              onChange={(event) => set("headline", event.target.value)}
              maxLength={240}
              placeholder="e.g. Computer science student & creative developer"
            />
          </label>
          <label>
            About you <span className="optional">optional</span>
            <textarea
              value={value.bio}
              onChange={(event) => set("bio", event.target.value)}
              maxLength={6000}
              rows={5}
              placeholder="Your interests, what you are working on, and where you want to go."
            />
          </label>
          <div className="student-details-two-up">
            <label>
              Location <span className="optional">optional</span>
              <input
                value={value.location}
                onChange={(event) => set("location", event.target.value)}
                maxLength={120}
                placeholder="e.g. Guildford, UK"
              />
            </label>
            <label>
              Email <span className="optional">optional</span>
              <input
                type="email"
                autoComplete="email"
                value={value.email}
                onChange={(event) => set("email", event.target.value)}
                maxLength={254}
                placeholder="you@example.com"
              />
            </label>
          </div>
          <details className="student-extra">
            <summary>
              Optional profile image{" "}
              <span>
                {value.photo ? "Photo added" : "Upload from your device"}
              </span>
            </summary>
            <div className="student-photo" aria-busy={photoBusy}>
              {value.photo && (
                <img
                  className="student-photo-preview"
                  src={value.photo}
                  alt="Your profile photo"
                />
              )}
              <div className="student-photo-controls">
                <label>
                  Profile photo <span className="optional">optional</span>
                  <input
                    ref={photoInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    disabled={disabled || photoBusy}
                    aria-describedby={photoHelpId}
                    onClick={(event) => {
                      event.currentTarget.value = "";
                    }}
                    onChange={(event) => {
                      void choosePhoto(event.target.files?.[0]);
                    }}
                  />
                </label>
                <p id={photoHelpId} className="help-text">
                  JPG, PNG, WebP or GIF · up to 15 MB. We resize it for your
                  portfolio.
                </p>
                {photoBusy && (
                  <p className="help-text" role="status">
                    Preparing your photo…
                  </p>
                )}
                {photoError && (
                  <p className="student-photo-error" role="alert">
                    {photoError}
                  </p>
                )}
                {value.photo && (
                  <button
                    className="text-button"
                    type="button"
                    disabled={disabled || photoBusy}
                    onClick={() => {
                      set("photo", "");
                      setPhotoError("");
                      if (photoInput.current) photoInput.current.value = "";
                    }}
                  >
                    <Trash /> Remove photo
                  </button>
                )}
              </div>
            </div>
          </details>
        </div>
      )}

      {showLinks && (
        <details className="student-links" open={expanded || undefined}>
          <summary>
            Links <span>{value.links.length || "None yet"}</span>
          </summary>
          <div className="student-details-list">
            {value.links.map((link) => (
              <div className="student-link-row" key={link.id}>
                <label>
                  Label
                  <input
                    value={link.label}
                    onChange={(event) =>
                      set(
                        "links",
                        value.links.map((candidate) =>
                          candidate.id === link.id
                            ? { ...candidate, label: event.target.value }
                            : candidate,
                        ),
                      )
                    }
                    maxLength={80}
                  />
                </label>
                <label>
                  URL
                  <input
                    value={link.url}
                    onChange={(event) =>
                      set(
                        "links",
                        value.links.map((candidate) =>
                          candidate.id === link.id
                            ? { ...candidate, url: event.target.value }
                            : candidate,
                        ),
                      )
                    }
                    maxLength={2048}
                    placeholder="https://…"
                  />
                </label>
                <button
                  className="icon-button student-remove"
                  type="button"
                  aria-label={`Remove ${link.label || "link"}`}
                  onClick={() =>
                    set(
                      "links",
                      value.links.filter(
                        (candidate) => candidate.id !== link.id,
                      ),
                    )
                  }
                >
                  <Trash />
                </button>
              </div>
            ))}
            <button
              className="text-button student-add"
              type="button"
              onClick={() =>
                set("links", [
                  ...value.links,
                  { id: newId("link"), label: "", url: "" },
                ])
              }
            >
              <Plus /> Add a link
            </button>
          </div>
        </details>
      )}

      <div className="student-categories">
        {moveMessage && (
          <p className="help-text" role="status">
            {moveMessage}
          </p>
        )}
        {categories.map((category) => (
          <details
            className="student-category"
            key={category}
            open={expanded || undefined}
            ref={(element) => {
              categoryRefs.current[category] = element;
            }}
          >
            <summary>
              {labels[category]}{" "}
              <span>{value[category].length || "None yet"}</span>
            </summary>
            <div className="student-details-list">
              {value[category].map((entry) =>
                category === "skills" ? (
                  <div className="student-skill-row" key={entry.id}>
                    <label>
                      Title
                      <input
                        value={entry.title}
                        onChange={(event) =>
                          updateEntry(category, entry.id, {
                            title: event.target.value,
                          })
                        }
                        maxLength={240}
                        placeholder="e.g. TypeScript"
                      />
                    </label>
                    <button
                      className="icon-button student-remove"
                      type="button"
                      aria-label={`Remove ${entry.title || "skill"}`}
                      onClick={() => removeEntry(category, entry.id)}
                    >
                      <Trash />
                    </button>
                  </div>
                ) : (
                  <fieldset className="student-entry" key={entry.id}>
                    <legend>
                      {entry.title ||
                        `New ${labels[category].toLowerCase()} entry`}
                    </legend>
                    <label>
                      Section
                      <select
                        aria-label="Section"
                        value={category}
                        disabled={disabled}
                        onChange={(event) =>
                          moveEntry(
                            category,
                            event.target
                              .value as (typeof studentCategories)[number],
                            entry,
                          )
                        }
                      >
                        {studentCategories.map((destination) => (
                          <option
                            key={destination}
                            value={destination}
                            disabled={
                              destination !== category &&
                              value[destination].length >= 40
                            }
                          >
                            {labels[destination]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Title
                      <input
                        value={entry.title}
                        onChange={(event) =>
                          updateEntry(category, entry.id, {
                            title: event.target.value,
                          })
                        }
                        maxLength={240}
                        placeholder={`e.g. ${labels[category]} entry`}
                      />
                    </label>
                    <div className="student-details-two-up">
                      <label>
                        Subtitle <span className="optional">optional</span>
                        <input
                          value={entry.subtitle}
                          onChange={(event) =>
                            updateEntry(category, entry.id, {
                              subtitle: event.target.value,
                            })
                          }
                          maxLength={240}
                        />
                      </label>
                      <label>
                        Date <span className="optional">optional</span>
                        <input
                          value={entry.date}
                          onChange={(event) =>
                            updateEntry(category, entry.id, {
                              date: event.target.value,
                            })
                          }
                          maxLength={100}
                          placeholder="e.g. 2024–2026"
                        />
                      </label>
                    </div>
                    <label>
                      Description <span className="optional">optional</span>
                      <textarea
                        value={entry.description}
                        onChange={(event) =>
                          updateEntry(category, entry.id, {
                            description: event.target.value,
                          })
                        }
                        maxLength={4000}
                        rows={3}
                      />
                    </label>
                    <details className="student-entry-extras">
                      <summary>
                        Links and images <span>optional</span>
                      </summary>
                      <div className="student-details-list">
                        <div className="student-details-two-up">
                          <label>
                            Link <span className="optional">optional</span>
                            <input
                              value={entry.url}
                              onChange={(event) =>
                                updateEntry(category, entry.id, {
                                  url: event.target.value,
                                })
                              }
                              maxLength={2048}
                              placeholder="https://…"
                            />
                          </label>
                          <label>
                            Image URL <span className="optional">optional</span>
                            <input
                              value={entry.image}
                              onChange={(event) =>
                                updateEntry(category, entry.id, {
                                  image: event.target.value,
                                })
                              }
                              maxLength={600000}
                              placeholder="https://…"
                            />
                          </label>
                        </div>
                        <label>
                          Image description{" "}
                          <span className="optional">optional</span>
                          <input
                            value={entry.imageAlt}
                            onChange={(event) =>
                              updateEntry(category, entry.id, {
                                imageAlt: event.target.value,
                              })
                            }
                            maxLength={240}
                          />
                        </label>
                        <label>
                          Tags{" "}
                          <span className="optional">
                            optional · comma separated
                          </span>
                          <input
                            value={entry.tags.join(", ")}
                            onChange={(event) =>
                              updateEntry(category, entry.id, {
                                tags: event.target.value
                                  .split(",")
                                  .map((tag) => tag.trim())
                                  .filter(Boolean),
                              })
                            }
                            maxLength={1200}
                          />
                        </label>
                      </div>
                    </details>
                    <button
                      className="text-button student-delete-entry"
                      type="button"
                      onClick={() => removeEntry(category, entry.id)}
                    >
                      <Trash /> Remove entry
                    </button>
                  </fieldset>
                ),
              )}
              <button
                className="text-button student-add"
                type="button"
                onClick={() => addEntry(category)}
              >
                <Plus /> Add {labels[category].toLowerCase()}
              </button>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
