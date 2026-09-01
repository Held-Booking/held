"use client";

const PROFESSIONS = [
  "Photographers",
  "Tutors",
  "Coaches",
  "Consultants",
  "Designers",
  "Developers",
  "Barbers",
  "Makeup artists",
  "Nail techs",
  "Hair stylists",
  "Therapists",
  "Personal trainers",
  "Yoga teachers",
  "Dentists",
  "Nurses",
  "Lawyers",
  "Accountants",
  "Architects",
  "Interior designers",
  "Videographers",
  "Editors",
  "Voice coaches",
  "Driving instructors",
  "Mechanics",
  "Electricians",
  "Tailors",
  "Chefs",
  "Event planners",
  "DJs",
  "MCs",
  "Real estate agents",
  "Surveyors",
  "Tattoo artists",
  "Spa therapists",
  "Massage therapists",
  "Career coaches",
  "Copywriters",
  "Brand strategists",
  "Product designers",
  "Mobile technicians",
  "Solar installers",
  "Farm consultants",
];

export function ProfessionsMarquee() {
  const row = [...new Set(PROFESSIONS)];
  const loop = [...row, ...row];

  return (
    <section className="relative z-10 py-8 sm:py-10" aria-label="Professions">
      <div className="held-marquee mx-auto max-w-[112rem]">
        <ul className="held-marquee-track">
          {loop.map((name, i) => (
            <li key={`${name}-${i}`} className="held-marquee-pill shrink-0">
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
