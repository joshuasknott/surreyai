import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { PortfolioThumbnail } from "../components/ui";
import { getTemplate } from "../data/templates";
import "./landing.css";

const artwork = "/images/landing/";

function StudioBrand() {
  return (
    <Link className="studio-brand" to="/" aria-label="Portfolio Studio home">
      <span className="studio-brand-mark" aria-hidden="true">
        <img
          src="/brand/ai-monogram-transparent.png"
          alt=""
          width="1254"
          height="1254"
        />
      </span>
      <span>Portfolio Studio</span>
    </Link>
  );
}

function DesignShowcase() {
  return (
    <div className="studio-designs">
      {[
        "studio-broadsheet-v1",
        "studio-meridian-v1",
        "studio-atelier-v1",
        "studio-gallery-v1",
      ].map((id) => {
        const template = getTemplate(id);
        return (
          <Link
            className="studio-design"
            key={id}
            to={`/designs?preview=${id}`}
            aria-label={`Preview ${template.name} design`}
          >
            <PortfolioThumbnail document={template.document} height={380} />
            <h3>{template.name}</h3>
          </Link>
        );
      })}
    </div>
  );
}

function EditorPreview() {
  const [headline, setHeadline] = useState("Designer & maker");
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  function finishEditing() {
    if (!headline.trim()) setHeadline("Designer & maker");
    setEditing(false);
    editButton.current?.focus();
  }
  return (
    <div className="studio-editor" aria-label="Try editing a sample portfolio">
      <div className="studio-editor-toolbar">
        <button
          ref={editButton}
          type="button"
          onClick={() => setEditing(true)}
          aria-controls="sample-headline"
          aria-expanded={editing}
        >
          Edit text
        </button>
        <Link to="/new" aria-label="Create a portfolio to edit with AI">
          Ask AI
        </Link>
      </div>
      <div className="studio-editor-page">
        <div className="studio-editor-name">Jordan Lee</div>
        {editing ? (
          <form
            className="studio-demo-form"
            onSubmit={(event) => {
              event.preventDefault();
              finishEditing();
            }}
          >
            <label className="studio-sr-only" htmlFor="sample-headline">
              Sample portfolio headline
            </label>
            <input
              id="sample-headline"
              autoFocus
              value={headline}
              maxLength={60}
              onChange={(event) => setHeadline(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  finishEditing();
                }
              }}
            />
            <button type="submit">Done</button>
          </form>
        ) : (
          <p id="sample-headline" className="studio-editor-headline">
            {headline}
          </p>
        )}
        <img
          className="studio-sketchbook"
          src={artwork + "sketchbook.webp"}
          alt="Open sketchbook with furniture drawings beside a handmade ceramic cup"
          width="1000"
          height="600"
          loading="lazy"
          decoding="async"
        />
        <div className="studio-editor-columns">
          <div>
            <h3>Selected work</h3>
            <p>A collection of furniture, objects and experiments.</p>
          </div>
          <div>
            <h3>About me</h3>
            <p>
              I’m a designer and maker, drawn to simple ideas and honest
              materials.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Landing() {
  const { user } = useAuth();
  return (
    <div className="studio-landing">
      <a className="studio-skip" href="#studio-main">
        Skip to content
      </a>
      <div className="studio-intro">
        <picture className="studio-hero-art" aria-hidden="true">
          <source
            media="(max-width: 700px)"
            srcSet={artwork + "hero-studio-1000.webp"}
          />
          <img
            src={artwork + "hero-studio.webp"}
            alt=""
            width="2000"
            height="1000"
            fetchPriority="high"
          />
        </picture>
        <header className="studio-header studio-container">
          <StudioBrand />
          <nav aria-label="Main navigation">
            <Link to="/designs">Explore designs</Link>
            <Link to={user ? "/dashboard" : "/auth"}>
              {user ? "My portfolios" : "Sign in"}
            </Link>
          </nav>
        </header>
        <section
          className="studio-hero studio-container"
          aria-labelledby="studio-title"
        >
          <h1 id="studio-title">
            A portfolio that
            <br />
            feels like you.
          </h1>
          <p>Bring your projects, experience and ideas together.</p>
          <div className="studio-hero-actions">
            <Link className="studio-button" to="/new">
              Create your portfolio
            </Link>
            <Link className="studio-text-link" to="/designs">
              Explore designs
            </Link>
          </div>
        </section>
      </div>
      <main id="studio-main" tabIndex={-1}>
        <section
          className="studio-gallery studio-container"
          aria-labelledby="studio-gallery-title"
        >
          <div className="studio-gallery-heading">
            <h2 id="studio-gallery-title">
              Find your kind
              <br />
              of different.
            </h2>
            <p>
              Twelve starting points.
              <br />
              Make any of them yours.
            </p>
          </div>
          <DesignShowcase />
          <div className="studio-gallery-action">
            <Link className="studio-text-link" to="/designs">
              Explore all designs
            </Link>
          </div>
        </section>
        <section
          className="studio-edit-section"
          aria-labelledby="studio-edit-title"
        >
          <div className="studio-container studio-edit-layout">
            <div className="studio-edit-copy">
              <h2 id="studio-edit-title">
                Make it yours.
                <br />
                Down to the details.
              </h2>
              <p>
                Edit directly, or ask AI for a hand.
                <br />
                You decide what changes.
              </p>
              <Link className="studio-text-link" to="/new">
                Start creating
              </Link>
            </div>
            <EditorPreview />
          </div>
        </section>
        <section
          className="studio-process studio-container"
          aria-labelledby="studio-process-title"
        >
          <div className="studio-process-layout">
            <h2 id="studio-process-title">
              From first draft
              <br />
              to live website.
            </h2>
            <ol>
              <li>
                <span className="studio-step" aria-hidden="true">
                  01
                </span>
                <div>
                  <h3>Bring your story</h3>
                  <p>Import your CV or add your experience.</p>
                </div>
              </li>
              <li>
                <span className="studio-step" aria-hidden="true">
                  02
                </span>
                <div>
                  <h3>Choose your direction</h3>
                  <p>Pick a design and make it your own.</p>
                </div>
              </li>
              <li>
                <span className="studio-step" aria-hidden="true">
                  03
                </span>
                <div>
                  <h3>Put it out there</h3>
                  <p>Publish your site. Share your link.</p>
                </div>
              </li>
            </ol>
          </div>
          <p className="studio-ownership">
            Your work stays yours. Download your files whenever you need them.
          </p>
        </section>
        <section
          className="studio-closing"
          aria-labelledby="studio-closing-title"
        >
          <div className="studio-container studio-closing-layout">
            <h2 id="studio-closing-title">
              Your next chapter
              <br />
              starts here.
            </h2>
            <div>
              <Link className="studio-button studio-button-dark" to="/new">
                Create your portfolio
              </Link>
              <p>Free to start. No coding needed.</p>
            </div>
          </div>
        </section>
      </main>
      <footer className="studio-footer studio-container">
        <div>
          <StudioBrand />
          <p>
            <a href="https://surreyaisociety.org">By Surrey AI Society</a>
          </p>
        </div>
        <nav aria-label="Footer navigation">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <a href="https://surreyaisociety.org/resources">Society resources</a>
          <a
            href="https://github.com/joshuasknott/surreyai/tree/main/apps/portfoliostudio"
            target="_blank"
            rel="noreferrer"
          >
            Source code
          </a>
        </nav>
      </footer>
    </div>
  );
}
