export interface PersonalInfo {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  title: string;
  summary: string;
}

export interface Education {
  id: string;
  degree: string;
  institution: string;
  field: string;
  startYear: string;
  endYear: string;
  grade: string;
}

export interface Experience {
  id: string;
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

export interface Skill {
  id: string;
  name: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'expert';
  category: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  technologies: string;
  link: string;
  startDate: string;
  endDate: string;
}

export interface Certification {
  id: string;
  name: string;
  issuer: string;
  date: string;
  link: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  date: string;
}

export interface Volunteer {
  id: string;
  organization: string;
  role: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

export interface Publication {
  id: string;
  title: string;
  venue: string;
  date: string;
  link: string;
  description: string;
}

export interface Language {
  id: string;
  name: string;
  proficiency: 'native' | 'fluent' | 'intermediate' | 'basic';
}

export interface SocialLink {
  id: string;
  platform: string;
  url: string;
}

export type ResumeTemplate = 'professional' | 'modern' | 'minimal' | 'google' | 'microsoft';

export interface ResumeTarget {
  role: string;
  industry: string;
  experienceLevel: string;
  country: string;
}

export interface CategorizedSkills {
  programmingLanguages: string[];
  frameworks: string[];
  libraries: string[];
  databases: string[];
  cloud: string[];
  devops: string[];
  aiMl: string[];
  softSkills: string[];
}

export interface EnhancedExperience extends Experience {
  achievements: string;
  technologies: string;
}

export interface EnhancedProject extends Project {
  techStack: string;
  liveDemo: string;
  contributions: string;
  results: string;
}

export interface ResumeData {
  personalInfo: PersonalInfo;
  education: Education[];
  experience: EnhancedExperience[];
  skills: Skill[];
  projects: EnhancedProject[];
  certifications: Certification[];
  achievements: Achievement[];
  languages: Language[];
  socialLinks: SocialLink[];
  volunteer: Volunteer[];
  publications: Publication[];
  template: ResumeTemplate;
  target: ResumeTarget;
  interests: string[];
  colorTheme: string;
  fontFamily: string;
}

export function createEmptyResume(): ResumeData {
  return {
    personalInfo: {
      fullName: '',
      email: '',
      phone: '',
      location: '',
      title: '',
      summary: '',
    },
    education: [],
    experience: [],
    skills: [],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    socialLinks: [],
    volunteer: [],
    publications: [],
    template: 'professional',
    target: { role: '', industry: '', experienceLevel: '', country: '' },
    interests: [],
    colorTheme: 'emerald',
    fontFamily: 'sans',
  };
}

import { getUserFromStorage, getCurrentUserId, scopedKey } from '@/lib/userSession';

const STORAGE_KEY = 'vidyguide-resume-data';

export function saveResume(data: ResumeData): void {
  try {
    localStorage.setItem(scopedKey(STORAGE_KEY, getCurrentUserId()), JSON.stringify(data));
  } catch {
    /* storage full or unavailable */
  }
}

/**
 * Canonical plain-text serialization of the resume form state. Used to build
 * the PDF when no AI-generated text has been produced yet, so the downloaded
 * PDF always reflects the current builder data (single source of truth).
 */
export function serializeResumeText(data: ResumeData): string {
  const lines: string[] = [];
  const { personalInfo } = data;

  if (personalInfo.fullName) lines.push(personalInfo.fullName);
  if (personalInfo.title) lines.push(personalInfo.title);
  const contact: string[] = [];
  if (personalInfo.email) contact.push(personalInfo.email);
  if (personalInfo.phone) contact.push(personalInfo.phone);
  if (personalInfo.location) contact.push(personalInfo.location);
  for (const l of data.socialLinks) {
    if (l.url) contact.push(`${l.platform}: ${l.url.replace(/^https?:\/\//, '')}`);
  }
  if (contact.length > 0) lines.push(contact.join('  |  '));
  lines.push('');

  const pushSection = (title: string, items: string[]) => {
    const filtered = items.filter(Boolean);
    if (filtered.length === 0) return;
    lines.push(title.toUpperCase(), '');
    for (const item of filtered) lines.push(`• ${item}`, '');
  };

  if (personalInfo.summary) {
    lines.push('PROFESSIONAL SUMMARY', '', personalInfo.summary, '');
  }

  pushSection('EXPERIENCE', data.experience.map((e) => {
    const period = `${e.startDate} - ${e.current ? 'Present' : e.endDate}`.trim();
    const parts = [`${e.role}${e.company ? ' at ' + e.company : ''}`, period, e.location];
    const text = [parts.filter(Boolean).join('  |  '), e.description, e.achievements ? 'Achievements: ' + e.achievements : '', e.technologies ? 'Tech: ' + e.technologies : ''].filter(Boolean).join('\n');
    return text;
  }));

  pushSection('EDUCATION', data.education.map((e) => [
    `${e.degree}${e.field ? ', ' + e.field : ''}`, e.institution,
    `${e.startYear} - ${e.endYear}${e.grade ? ', Grade: ' + e.grade : ''}`,
  ].filter(Boolean).join('\n')));

  pushSection('SKILLS', [data.skills.map((s) => s.name).join(', ')]);

  pushSection('PROJECTS', data.projects.map((p) => [
    p.title, p.technologies ? 'Technologies: ' + p.technologies : '', p.description,
  ].filter(Boolean).join('\n')));

  pushSection('CERTIFICATIONS', data.certifications.map((c) => [
    c.name, c.issuer ? '- ' + c.issuer : '', c.date ? `(${c.date})` : '',
  ].filter(Boolean).join(' ')));

  pushSection('ACHIEVEMENTS', data.achievements.map((a) => [
    a.title, a.description || '',
  ].filter(Boolean).join(': ')));

  pushSection('LANGUAGES', data.languages.map((l) => `${l.name} (${l.proficiency})`));

  pushSection('HOBBIES & INTERESTS', data.interests.map((i) => i));

  return lines.join('\n').trim();
}

export function loadResume(): ResumeData {
  const userId = getCurrentUserId();
  const key = scopedKey(STORAGE_KEY, userId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as ResumeData;
      return parsed;
    }
  } catch {
    /* corrupted data */
  }

  // Legacy unscoped drafts (pre-isolation versions). Only migrated when the
  // draft email matches the signed-in user — a different user must never
  // inherit a previous user's draft.
  try {
    const legacyRaw = localStorage.getItem(STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as ResumeData;
      if (userId !== null) {
        const currentUser = getUserFromStorage();
        const legacyEmail = (parsed.personalInfo?.email || '').trim().toLowerCase();
        const currentEmail = (currentUser?.email || '').trim().toLowerCase();
        if (legacyEmail && currentEmail && legacyEmail === currentEmail) {
          localStorage.setItem(key, legacyRaw);
          localStorage.removeItem(STORAGE_KEY);
          return parsed;
        }
      } else {
        return parsed;
      }
    }
  } catch {
    /* corrupted data */
  }
  return createEmptyResume();
}

export function createEmptyEnhancedExperience(): EnhancedExperience {
  return {
    id: crypto.randomUUID(), company: '', role: '', location: '',
    startDate: '', endDate: '', current: false, description: '',
    achievements: '', technologies: '',
  };
}

export function createEmptyEnhancedProject(): EnhancedProject {
  return {
    id: crypto.randomUUID(), title: '', description: '', technologies: '',
    techStack: '', link: '', liveDemo: '', contributions: '', results: '',
    startDate: '', endDate: '',
  };
}

export function createEmptyEducation(): Education {
  return { id: crypto.randomUUID(), degree: '', institution: '', field: '', startYear: '', endYear: '', grade: '' };
}

export function createEmptyCertification(): Certification {
  return { id: crypto.randomUUID(), name: '', issuer: '', date: '', link: '' };
}

export function createEmptyAchievement(): Achievement {
  return { id: crypto.randomUUID(), title: '', description: '', date: '' };
}

export function createEmptyVolunteer(): Volunteer {
  return { id: crypto.randomUUID(), organization: '', role: '', startDate: '', endDate: '', current: false, description: '' };
}

export function createEmptyPublication(): Publication {
  return { id: crypto.randomUUID(), title: '', venue: '', date: '', link: '', description: '' };
}
