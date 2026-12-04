import type es from '../es/common';
import type { Catalog } from '../../catalog';

const common: Catalog<typeof es> = {
  app: {
    name: 'PDF Audit',
    tagline: 'PDF document auditing',
    skipToContent: 'Skip to content',
    exportJson: 'Export JSON',
    newAnalysis: 'New analysis',
    themeToLight: 'Switch to light theme',
    themeToDark: 'Switch to dark theme',
    language: 'Language',
    errorTitle: 'The document could not be analyzed',
    analyzeAnother: 'Analyze another file',
    exportSuffix: 'audit',
    repository: 'Source code on GitHub',
  },

  languages: {
    es: 'Español',
    en: 'English',
  },

  upload: {
    title: 'PDF document auditing',
    lead: 'Inspect the internal structure, versions, digital signatures and risks of a PDF according to ISO 32000.',
    dropHere: 'Drop a PDF here',
    dropRelease: 'Release the file to analyze it',
    browsePrefix: 'or',
    browse: 'choose a file',
    browseSuffix: 'from your computer',
    notPdf: '“{{name}}” does not look like a PDF. Choose a file with the .pdf extension.',
    privacy: 'The file is processed entirely in your browser. It is never sent to any server.',
    capabilities: {
      signatures: {
        title: 'Digital signatures',
        text: 'Integrity, certificates, timestamps and DocMDP certification.',
      },
      revisions: {
        title: 'Revisions',
        text: 'Incremental updates, changes made after signing and previous versions.',
      },
      structure: {
        title: 'Complete structure',
        text: 'Metadata, pages, annotations, forms, resources and object tree.',
      },
      risks: {
        title: 'Risks',
        text: 'JavaScript, automatic actions, attachments, encryption and permissions.',
      },
    },
  },

  processing: {
    cancel: 'Cancel',
    loadTitle: 'Loading the document',
    loading: 'Loading',
    loadedOf: '{{loaded}} of {{total}} read into local memory',
    analysisTitle: 'Analyzing the document',
    analyzing: 'Analyzing',
    waitingLoad: 'Waiting for the file to load…',
    preparing: 'Preparing the analysis…',
    stepProgress: 'Current step progress',
    steps: 'Analysis steps',
    stepsCount: 'Steps · {{done}} of {{total}}',
  },

  stepStatus: {
    pending: 'Pending',
    running: 'Running',
    done: 'Completed',
    skipped: 'Skipped',
    error: 'Error',
  },

  password: {
    title: 'Protected document',
    text: 'This PDF requires an open password. The password is only used in your browser to decrypt the document.',
    label: 'Password',
    wrong: 'Incorrect password. Please try again.',
    skip: 'Skip content',
    unlock: 'Unlock',
  },

  checkStatus: {
    pass: 'Passed',
    warn: 'Warning',
    fail: 'Failed',
    unknown: 'Not evaluated',
  },

  severity: {
    high: 'High',
    medium: 'Medium',
    low: 'Low',
    info: 'Informational',
  },

  ui: {
    copy: 'Copy',
    copyWhat: 'Copy {{what}}',
    copied: 'Copied',
    copiedToClipboard: 'Copied to clipboard',
    search: 'Search…',
    searchIn: 'Search {{label}}',
    items_one: '{{count, number}} item',
    items_other: '{{count, number}} items',
    noItems: 'No items.',
    details: 'Details',
    showDetails: 'Show details',
    previous: 'Previous',
    next: 'Next',
    pageOf: 'Page {{page}} of {{total}}',
    pagination: '{{label}} pagination',
    sectionError: 'This section could not be displayed',
    loading: 'Loading…',
    standardHelp: 'Read {{ref}} (opens in a new tab)',
  },

  values: {
    yes: 'Yes',
    no: 'No',
    none: 'None',
    notEvaluated: 'Not evaluated',
    unnamed: '(unnamed)',
    untitled: '(untitled)',
    direct: '(direct)',
    encrypted: '(encrypted)',
    truncated: '… (truncated)',
  },

  format: {
    paper: {
      A3: 'A3',
      A4: 'A4',
      A5: 'A5',
      letter: 'Letter',
      legal: 'Legal',
      tabloid: 'Tabloid',
    },
    portrait: 'portrait',
    landscape: 'landscape',
  },
};

export default common;
