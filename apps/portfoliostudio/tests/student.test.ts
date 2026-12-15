import { describe, expect, it } from "vitest";
import {
  deduplicateProfileLinks,
  distinctIntroduction,
  extractStudentProfile,
  studentProfileSchema,
} from "../shared/student";
import { compoundCv } from "./fixtures/compound-cv";

describe("student profile extraction", () => {
  it("separates repeated introduction text without dropping distinct prose or matching partial phrases", () => {
    expect(
      distinctIntroduction(
        "Research student.",
        "Research student. I study urban space.\n\nI also volunteer.",
      ),
    ).toBe("I study urban space.\n\nI also volunteer.");
    expect(distinctIntroduction("Research student", "Research student.")).toBe(
      "",
    );
    expect(
      distinctIntroduction(
        "Research student",
        "Research student with an interest in public space.",
      ),
    ).toBe("Research student with an interest in public space.");
    expect(
      distinctIntroduction("C++ developer", "C++ developer. I build tools."),
    ).toBe("I build tools.");
    expect(
      distinctIntroduction(
        "Research student",
        "I study public space. Research student work informs my approach.",
      ),
    ).toBe("I study public space. Research student work informs my approach.");
    expect(
      distinctIntroduction(
        "Research student",
        "RESEARCH  STUDENT\nI study public space.",
      ),
    ).toBe("I study public space.");
  });
  it("deduplicates URL variants while keeping distinct accounts, pages and query destinations", () => {
    const urls = [
      "https://linkedin.com/in/alex",
      "https://www.linkedin.com/in/alex/",
      "http://www.linkedin.com/in/alex",
      "https://linkedin.com/in/sam",
      "https://example.com/work?project=one",
      "https://example.com/work?project=two",
      "https://example.com/work#design",
      "https://example.com/work#research",
      "",
      "",
    ];
    const links = urls.map((url, index) => ({
      id: String(index),
      label: "Link",
      url,
    }));
    expect(deduplicateProfileLinks(links).map((link) => link.url)).toEqual([
      urls[0],
      ...urls.slice(3),
    ]);
    const { profile } = extractStudentProfile(
      `Alex Morgan\n${urls.slice(0, 4).join(" | ")}\nSkills\nWriting, research`,
    );
    expect(profile.links.map((link) => link.url)).toEqual([urls[0], urls[3]]);
  });
  it.each([
    ["Student Representative", "volunteering"],
    ["Class Representative", "volunteering"],
    ["Community Tester Programme", "volunteering"],
    ["Beta Tester Program", "volunteering"],
    ["Software Tester", "experience"],
    ["Volunteer Coordinator", "experience"],
  ] as const)(
    "classifies %s by role rather than organisation",
    (title, category) => {
      const { profile } = extractStudentProfile(
        `Morgan Evans\nAdditional Experience\n${title} | Example Organisation | 2024–2025\nContributed to the programme.`,
      );
      expect(profile[category][0].title).toBe(title);
      expect(profile.experience.length + profile.volunteering.length).toBe(1);
    },
  );
  it.each([
    [
      "Aisha Bello",
      "Registered nurse with experience in acute care",
      "and community health. I support patients and train new colleagues.",
    ],
    [
      "Sam Taylor",
      "Graphic designer creating accessible print and digital",
      "experiences for charities. My work includes branding and exhibition design.",
    ],
    [
      "Lee Chen",
      "Mechanical engineer developing sustainable transport",
      "with multidisciplinary teams. I specialise in prototyping and testing.",
    ],
  ])(
    "preserves the complete wrapped introduction for %s",
    (name, first, rest) => {
      const { profile } = extractStudentProfile(
        `${name}\n${first}\n${rest}\nEducation\nDiploma | Example College | 2020–2023`,
      );
      expect(profile.bio).toBe(rest.split(". ").slice(1).join(". "));
      expect(profile.headline).toBe(`${first} ${rest.split(". ")[0]}.`);
      expect(`${profile.headline} ${profile.bio}`).toBe(`${first} ${rest}`);
    },
  );

  it("recognises compound volunteering headings and explicit volunteer roles without inferring unpaid work", () => {
    const { profile } = extractStudentProfile(`Jordan Smith
Work Experience
Volunteer tutor | Community Centre | 2023–2024
Supported weekend events.
Software Tester | Research Company | 2024–2025
Tested new releases.
Additional Community & Voluntary Experience
Mentor | Youth Club | 2022–2023
Helped students prepare for exams.
Technical & Professional Skills
Tools: Excel, PowerPoint
Communication, teamwork`);
    expect(profile.volunteering.map((entry) => entry.title)).toEqual([
      "Mentor",
      "Volunteer tutor",
    ]);
    expect(profile.experience.map((entry) => entry.title)).toEqual([
      "Software Tester",
    ]);
    expect(profile.skills.map((entry) => entry.title)).toEqual([
      "Excel",
      "PowerPoint",
      "Communication",
      "teamwork",
    ]);
  });

  it("recognises compound headings without spilling projects and leadership into education", () => {
    const { profile } = extractStudentProfile(compoundCv);
    expect(profile.name).toBe("Riley Harper");
    expect(profile.headline).toBe(
      "Final-year History & Politics student building software and leading student societies.",
    );
    expect(profile.bio).toBe(
      "Creator of StudyDesk; secured project funding and grew the Computing Society membership. Seeking graduate roles in product management and technology.",
    );
    expect(profile.links).toHaveLength(3);
    expect(profile.links[0].url).toBe("https://rileyharper.tech/");
    expect(profile.education).toHaveLength(1);
    expect(profile.education[0]).toMatchObject({
      title: "BSc History & Politics",
      subtitle: "Example University",
      date: "Sep 2023 - Jun 2026 (expected)",
      description: "Second-year average: 65%",
    });
    expect(profile.projects).toHaveLength(4);
    expect(profile.projects[0]).toMatchObject({
      title: "StudyDesk",
      subtitle: "AI workspace",
      url: "https://desk.example.com/",
    });
    expect(profile.projects[0].description).toContain(
      "using a choice of AI providers.",
    );
    expect(profile.experience).toHaveLength(6);
    expect(profile.volunteering).toHaveLength(2);
    expect(profile.experience[0]).toMatchObject({
      title: "President",
      subtitle: "Computing Society",
    });
    expect(profile.experience[2]).toMatchObject({
      title: "Vice President",
      subtitle: "Neuroscience Society",
    });
    expect(profile.experience[3]).toMatchObject({
      title: "Student Ambassador",
      subtitle: "Example University",
      date: "Oct 2024-present",
    });
    expect(profile.volunteering[0]).toMatchObject({
      title: "elected History Course Representative",
      subtitle: "Example University",
      date: "2024/25",
    });
    expect(profile.experience[4]).toMatchObject({
      title: "Kitchen Associate",
      subtitle: "Campus Cafe",
      date: "Mar-Oct 2023",
    });
    expect(profile.experience[5]).toMatchObject({
      title: "Bar & Waiting Staff",
      subtitle: "Village Inn",
      date: "Jul-Sep 2021",
    });
    expect(profile.volunteering[1]).toMatchObject({
      title: "Trusted Tester Program",
      subtitle: "Example Labs",
      description: "access to pre-release features and feedback tools.",
    });
    expect(profile.skills.map((entry) => entry.title)).toEqual([
      "TypeScript",
      "JavaScript",
      "Rust",
      "React",
      "Next.js",
      "Astro",
      "Tauri",
      "Electron",
      "Convex",
      "SQLite",
      "Git/GitHub",
      "GitHub Actions",
      "Vitest",
      "Playwright",
      "Product scoping",
      "workflow design",
      "stakeholder coordination",
      "team leadership",
    ]);
    expect(profile.interests).toEqual([]);
    expect(profile.achievements).toEqual([]);
    expect(JSON.stringify(profile)).not.toContain("7700");
  });

  it("keeps ordinary sentences containing section words inside their entry", () => {
    const { profile } = extractStudentProfile(
      "Alex Morgan\nSelected Product and Software Projects\nCampus Map — 2025\nBuilt software projects and taught technical skills.\nAdditional Work Experience\nMentor | Code Club | 2024–2025\nSupported students with their university experience.",
    );
    expect(profile.projects).toHaveLength(1);
    expect(profile.projects[0].description).toContain(
      "taught technical skills",
    );
    expect(profile.experience).toHaveLength(1);
    expect(profile.experience[0].description).toContain(
      "university experience",
    );
    expect(profile.skills).toEqual([]);
  });

  it("does not mistake framework names or email domains for personal websites", () => {
    const { profile } = extractStudentProfile(
      "Alex Morgan\nalex@example.com\nhttps://example.company\nexample.dev\nNext.js\nSkills\nNext.js, Node.js",
    );
    expect(profile.links.map((link) => link.url)).toEqual([
      "https://example.company/",
      "https://example.dev/",
    ]);
  });

  it("keeps framework punctuation in a short professional headline", () => {
    const { profile } = extractStudentProfile(
      "Alex Morgan\nFull-stack Next.js developer\nEducation\nBSc Computer Science, Example University, 2023–2026",
    );
    expect(profile.headline).toBe("Full-stack Next.js developer");
    expect(profile.bio).toBe("");
  });
  it("keeps explicit facts across common CV sections without inventing details", () => {
    const result = extractStudentProfile(`
      Alex Morgan
      alex@example.com
      Based in Guildford
      https://github.com/alexmorgan

      Profile
      Date of Birth - 01/01/2000
      42 High Street, Guildford
      GU2 7XH
      Computer science student interested in accessible tools.

      Education
      BSc Computer Science, University of Surrey, 2024–2027

      Experience
      Student developer, Campus Lab, 2025–Present
      Built a small scheduling tool.

      Projects
      Study planner: A coursework planning prototype.

      Skills
      TypeScript, React, SQL

      Date of birth: 01/01/2000
      12 Example Street, Guildford
    `);
    expect(result.method).toBe("local");
    expect(result.profile.name).toBe("Alex Morgan");
    expect(result.profile.email).toBe("alex@example.com");
    expect(result.profile.location).toBe("Guildford");
    expect(result.profile.bio).toContain("accessible tools");
    expect(result.profile.bio).not.toContain("01/01/2000");
    expect(result.profile.bio).not.toContain("High Street");
    expect(result.profile.bio).not.toContain("GU2 7XH");
    expect(result.profile.education[0]?.title).toContain(
      "BSc Computer Science",
    );
    expect(result.profile.experience[0]?.date).toContain("2025");
    expect(result.profile.projects[0]?.title).toBe("Study planner");
    expect(result.profile.skills.map((entry) => entry.title)).toEqual([
      "TypeScript",
      "React",
      "SQL",
    ]);
    expect(JSON.stringify(result.profile)).not.toContain("Example Street");
    expect(JSON.stringify(result.profile)).not.toContain("01/01/2000");
  });

  it("returns an empty bounded profile for missing text", () => {
    const result = extractStudentProfile("");
    expect(result.profile.version).toBe(1);
    expect(result.profile.education).toEqual([]);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it("autofills every details section from common CV headings and contact formats", () => {
    const { profile } = extractStudentProfile(`
      Amélie O’Connor
      Computer science student and developer
      Guildford, United Kingdom | amelie@example.com
      linkedin.com/in/amelie | github.com/amelie

      Personal Profile
      I build accessible tools for students and local communities.

      EDUCATION & QUALIFICATIONS
      BSc Computer Science, University of Surrey, 2023–2026

      PROFESSIONAL EXPERIENCE
      Software Intern
      Bright Labs
      June 2025 – September 2025
      • Built accessible reporting tools.
      • Improved keyboard navigation.
      Library Assistant
      Surrey Library
      2024–2025
      • Supported student research.

      Academic Projects
      Campus Route: A wayfinding prototype for new students.
      Tech stack: React, TypeScript
      github.com/amelie/campus-route

      Volunteer Experience
      Mentor, Code Club, 2025–Present
      • Helped beginners learn Python.

      Technical Skills: TypeScript, Python; SQL
      Languages: English, French
      Hobbies & Interests: Climbing; photography
      Awards & Achievements
      • Hackathon finalist, 2025
      • Dean’s List, 2024
      References
      Available on request.
    `);
    expect(profile.name).toBe("Amélie O’Connor");
    expect(profile.headline).toBe("Computer science student and developer");
    expect(profile.location).toBe("Guildford, United Kingdom");
    expect(profile.email).toBe("amelie@example.com");
    expect(profile.links).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "LinkedIn",
          url: "https://linkedin.com/in/amelie",
        }),
        expect.objectContaining({
          label: "GitHub",
          url: "https://github.com/amelie",
        }),
      ]),
    );
    expect(profile.bio).toBe(
      "I build accessible tools for students and local communities.",
    );
    expect(profile.education[0]).toMatchObject({
      title: "BSc Computer Science",
      subtitle: "University of Surrey",
      date: "2023–2026",
    });
    expect(profile.experience).toHaveLength(2);
    expect(profile.experience[0]).toMatchObject({
      title: "Software Intern",
      subtitle: "Bright Labs",
      date: "June 2025 – September 2025",
      description:
        "Built accessible reporting tools. Improved keyboard navigation.",
    });
    expect(profile.experience[1]).toMatchObject({
      title: "Library Assistant",
      subtitle: "Surrey Library",
      date: "2024–2025",
    });
    expect(profile.projects[0]).toMatchObject({
      title: "Campus Route",
      description: "A wayfinding prototype for new students.",
      tags: ["React", "TypeScript"],
      url: "https://github.com/amelie/campus-route",
    });
    expect(profile.volunteering[0]).toMatchObject({
      title: "Mentor",
      subtitle: "Code Club",
      description: "Helped beginners learn Python.",
    });
    expect(profile.skills.map((entry) => entry.title)).toEqual([
      "TypeScript",
      "Python",
      "SQL",
      "English",
      "French",
    ]);
    expect(profile.interests.map((entry) => entry.title)).toEqual([
      "Climbing",
      "photography",
    ]);
    expect(profile.achievements).toHaveLength(2);
    expect(JSON.stringify(profile)).not.toContain("Available on request");
  });

  it("uses an unlabelled introduction and preserves bullets within dated jobs", () => {
    const { profile } = extractStudentProfile(`
      Name: Priya Shah
      Headline: Product designer
      I care about making complex services understandable and useful.
      1. Education
      BSc Design, Surrey, 09/2023 - 06/2026
      2. Work Experience
      Design Intern — Good Studio — Jan 2025 to Apr 2025

      • Conducted user interviews.
      • Designed accessible prototypes.

      Retail Assistant — Local Shop — 2023–2024
      • Supported customers.
    `);
    expect(profile.name).toBe("Priya Shah");
    expect(profile.headline).toBe("Product designer");
    expect(profile.bio).toBe(
      "I care about making complex services understandable and useful.",
    );
    expect(profile.education[0].date).toBe("09/2023 - 06/2026");
    expect(profile.experience).toHaveLength(2);
    expect(profile.experience[0]).toMatchObject({
      title: "Design Intern",
      subtitle: "Good Studio",
      date: "Jan 2025 to Apr 2025",
      description: "Conducted user interviews. Designed accessible prototypes.",
    });
  });

  it("collects repeated categories and excludes sensitive and reference sections", () => {
    const { profile } = extractStudentProfile(`
      Alex Morgan
      Location: 42 High Street, Guildford
      Date of birth: 01/01/2000
      Skills: Python, React
      Awards
      Hackathon finalist — 2025
      Certifications
      Cloud certificate — 2024
      Personal Details
      Home address: 12 Example Street, Guildford
      GU2 7XH
      References
      Jane Referee, jane.referee@example.com
    `);
    expect(profile.achievements.map((entry) => entry.title)).toEqual([
      "Hackathon finalist",
      "Cloud certificate",
    ]);
    expect(profile.location).toBe("");
    expect(profile.email).toBe("");
    const serialized = JSON.stringify(profile);
    expect(serialized).not.toContain("High Street");
    expect(serialized).not.toContain("Example Street");
    expect(serialized).not.toContain("01/01/2000");
    expect(serialized).not.toContain("GU2 7XH");
    expect(serialized).not.toContain("Jane Referee");
  });

  it("keeps multiple UK-style dated entries and does not mistake CV headings for names", () => {
    const result = extractStudentProfile(`
      CURRICULUM VITAE
      Priya Shah
      priya.shah@example.co.uk | https://www.linkedin.com/in/priyashah
      Location: Guildford, UK

      Education
      BSc Mathematics — University of Surrey — 2023–2026
      A levels — Guildford College — 2021–2023

      Work Experience
      Software Intern — Bright Labs — Jun 2025–Sep 2025
      Built internal reporting tools.
      Library Assistant — Surrey Library — 2024–2025

      Projects
      Data dashboard — 2025 — Coursework project
      Accessibility audit — 2024 — Student society project

      Skills
      Python, SQL, TypeScript
      User research, presentations

      Date of birth: 04/05/2003
      Address: 42 High Street, Guildford
    `);
    expect(result.profile.name).toBe("Priya Shah");
    expect(result.profile.education).toHaveLength(2);
    expect(result.profile.experience).toHaveLength(2);
    expect(result.profile.projects).toHaveLength(2);
    expect(result.profile.skills.map((entry) => entry.title)).toEqual([
      "Python",
      "SQL",
      "TypeScript",
      "User research",
      "presentations",
    ]);
    expect(result.profile.location).toBe("Guildford, UK");
    expect(JSON.stringify(result.profile)).not.toContain("04/05/2003");
    expect(JSON.stringify(result.profile)).not.toContain("High Street");
  });

  it("handles contact sections, spaced education metadata and grouped skills", () => {
    const { profile } = extractStudentProfile(`
      Contact
      Alex Morgan
      Data science student
      alex@example.com
      Guildford, UK
      Education
      BSc Computer Science — 2023–2026

      University of Surrey

      MSc Data Science
      Example University
      Technical Skills
      Programming languages: Python, SQL
      Frameworks: React, Vue
    `);
    expect(profile.name).toBe("Alex Morgan");
    expect(profile.headline).toBe("Data science student");
    expect(profile.email).toBe("alex@example.com");
    expect(profile.location).toBe("Guildford, UK");
    expect(profile.education).toHaveLength(2);
    expect(profile.education[0]).toMatchObject({
      title: "BSc Computer Science",
      subtitle: "University of Surrey",
      date: "2023–2026",
    });
    expect(profile.education[1]).toMatchObject({
      title: "MSc Data Science",
      subtitle: "Example University",
      date: "",
    });
    expect(profile.skills.map((entry) => entry.title)).toEqual([
      "Python",
      "SQL",
      "React",
      "Vue",
    ]);
  });

  it("validates bounded safe links and image fields", () => {
    expect(
      studentProfileSchema.safeParse({
        version: 1,
        name: "A",
        links: [{ id: "x", label: "x", url: "javascript:alert(1)" }],
      }).success,
    ).toBe(false);
    expect(
      studentProfileSchema.safeParse({
        version: 1,
        photo: "https://example.com/photo.webp",
      }).success,
    ).toBe(true);
  });

  it("bounds unusually long CV sections instead of dropping the whole profile", () => {
    const result = extractStudentProfile(
      `Alex Morgan\nSkills\n${Array.from(
        { length: 45 },
        (_, index) => `Skill ${index + 1}`,
      ).join("\n")}`,
    );
    expect(result.profile.skills).toHaveLength(40);
    expect(result.warnings).toContain(
      "skills entries were limited to the first 40 items.",
    );
  });
});
