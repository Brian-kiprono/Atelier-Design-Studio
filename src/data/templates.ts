import {
  createEllipseNode,
  createFrameNode,
  createPolygonNode,
  createRectangleNode,
  createTextNode,
} from '@/src/editor/document/nodeFactory';
import type {
  AtelierDocument,
  ComponentDefinition,
  DesignToken,
  FrameNode,
  InstanceNode,
  Page,
  SceneNode,
} from '@/src/types/document';
import { generateId } from '@/src/utils/id';

export interface ProjectTemplateMeta {
  id: string;
  name: string;
  category: string;
  description: string;
  dimensionsLabel: string;
  accentHex: string;
  createDocument: (customName?: string) => AtelierDocument;
}

function defaultTokens(): DesignToken[] {
  return [
    { id: 'tok_brand', name: 'Brand / Primary', category: 'color', value: '#2563EB' },
    { id: 'tok_ink', name: 'Ink / Heading', category: 'color', value: '#0F172A' },
    { id: 'tok_muted', name: 'Ink / Secondary', category: 'color', value: '#64748B' },
    { id: 'tok_surface', name: 'Surface / Card', category: 'color', value: '#F8FAFC' },
    {
      id: 'tok_type_h1',
      name: 'Display Heading',
      category: 'typography',
      value: {
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 32,
        fontWeight: 700,
        lineHeight: 1.2,
        letterSpacing: -0.5,
      },
    },
    {
      id: 'tok_type_body',
      name: 'Body Copy',
      category: 'typography',
      value: {
        fontFamily: 'DM Sans',
        fontSize: 15,
        fontWeight: 400,
        lineHeight: 1.5,
        letterSpacing: 0,
      },
    },
    { id: 'tok_radius_md', name: 'Radius / Card', category: 'radius', value: 12 },
    { id: 'tok_space_md', name: 'Spacing / Unit', category: 'spacing', value: 16 },
    {
      id: 'tok_shadow_soft',
      name: 'Elevation / Soft',
      category: 'shadow',
      value: { color: 'rgba(15, 23, 42, 0.10)', offsetX: 0, offsetY: 8, blur: 20 },
    },
  ];
}

function addChildToFrame(
  nodes: Record<string, SceneNode>,
  frame: FrameNode,
  child: SceneNode,
): void {
  child.parentId = frame.id;
  nodes[child.id] = child;
  frame.children.push(child.id);
}

function baseDoc(
  name: string,
  pages: Page[],
  tokens: DesignToken[] = defaultTokens(),
): AtelierDocument {
  const now = new Date().toISOString();
  return {
    formatVersion: '1.0.0',
    id: generateId('doc'),
    name,
    createdAt: now,
    updatedAt: now,
    starred: false,
    trashedAt: null,
    folderId: null,
    workspaceCategory: 'projects',
    pages,
    activePageId: pages[0].id,
    tokens,
    components: {},
    prototype: { startFrameIdByPage: {}, connections: [] },
    comments: [],
    assets: {},
  };
}

export function createBlankDocument(name = 'Untitled Design'): AtelierDocument {
  const page: Page = {
    id: generateId('pg'),
    name: 'Page 1',
    rootIds: [],
    nodes: {},
  };
  return baseDoc(name, [page]);
}

function createMobileAppDocument(name = 'Mobile Application'): AtelierDocument {
  const nodes: Record<string, SceneNode> = {};
  const frame = createFrameNode({
    x: 120,
    y: 80,
    width: 390,
    height: 844,
    name: 'Home Screen',
    backgroundColor: '#FFFFFF',
  });
  frame.cornerRadius = 32;
  nodes[frame.id] = frame;

  const headerBg = createRectangleNode({
    x: 20,
    y: 64,
    width: 350,
    height: 168,
    color: '#0F172A',
    cornerRadius: 20,
    name: 'Summary Card',
  });
  addChildToFrame(nodes, frame, headerBg);

  const kicker = createTextNode({
    x: 40,
    y: 88,
    text: 'Portfolio Balance',
    fontSize: 13,
    fontWeight: 500,
    color: '#94A3B8',
    width: 220,
    name: 'Kicker Label',
  });
  addChildToFrame(nodes, frame, kicker);

  const balance = createTextNode({
    x: 40,
    y: 114,
    text: '$48,290.40',
    fontSize: 32,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    width: 280,
    name: 'Balance Value',
  });
  addChildToFrame(nodes, frame, balance);

  const pillBtn = createRectangleNode({
    x: 40,
    y: 172,
    width: 132,
    height: 38,
    color: '#2563EB',
    cornerRadius: 10,
    name: 'Primary Button',
  });
  addChildToFrame(nodes, frame, pillBtn);

  const pillTxt = createTextNode({
    x: 56,
    y: 181,
    text: 'New Transfer',
    fontSize: 13,
    fontWeight: 600,
    color: '#FFFFFF',
    width: 104,
    name: 'Button Label',
  });
  addChildToFrame(nodes, frame, pillTxt);

  const sectionTitle = createTextNode({
    x: 20,
    y: 260,
    text: 'Recent Activity',
    fontSize: 16,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#0F172A',
    width: 220,
    name: 'Section Heading',
  });
  addChildToFrame(nodes, frame, sectionTitle);

  for (let i = 0; i < 3; i++) {
    const rowY = 298 + i * 76;
    const row = createRectangleNode({
      x: 20,
      y: rowY,
      width: 350,
      height: 64,
      color: '#F8FAFC',
      cornerRadius: 12,
      name: `Activity Row ${i + 1}`,
    });
    addChildToFrame(nodes, frame, row);

    const avatar = createEllipseNode({
      x: 34,
      y: rowY + 14,
      width: 36,
      height: 36,
      color: i === 0 ? '#DBEAFE' : i === 1 ? '#DCFCE7' : '#FEF3C7',
      name: `Icon ${i + 1}`,
    });
    addChildToFrame(nodes, frame, avatar);

    const itemTitle = createTextNode({
      x: 84,
      y: rowY + 14,
      text: ['Cloud Infrastructure', 'Design License', 'Studio Workspace'][i],
      fontSize: 14,
      fontWeight: 600,
      color: '#0F172A',
      width: 180,
      name: `Row Title ${i + 1}`,
    });
    addChildToFrame(nodes, frame, itemTitle);

    const itemAmount = createTextNode({
      x: 274,
      y: rowY + 20,
      text: ['-$240.00', '-$48.00', '+$1,250'][i],
      fontSize: 14,
      fontWeight: 600,
      color: i === 2 ? '#16A34A' : '#0F172A',
      width: 80,
      name: `Amount ${i + 1}`,
    });
    itemAmount.textAlign = 'right';
    addChildToFrame(nodes, frame, itemAmount);
  }

  const page: Page = {
    id: generateId('pg'),
    name: 'Mobile Flows',
    rootIds: [frame.id],
    nodes,
  };
  const doc = baseDoc(name, [page]);
  doc.prototype.startFrameIdByPage[page.id] = frame.id;
  return doc;
}

function createLandingPageDocument(name = 'Product Landing Page'): AtelierDocument {
  const nodes: Record<string, SceneNode> = {};
  const frame = createFrameNode({
    x: 80,
    y: 60,
    width: 1440,
    height: 900,
    name: 'Desktop Hero',
    backgroundColor: '#FFFFFF',
  });
  nodes[frame.id] = frame;

  const navBg = createRectangleNode({
    x: 0,
    y: 0,
    width: 1440,
    height: 76,
    color: '#FFFFFF',
    name: 'Top Navigation',
  });
  addChildToFrame(nodes, frame, navBg);

  const brand = createTextNode({
    x: 72,
    y: 24,
    text: 'Kestrel Cloud',
    fontSize: 20,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#0F172A',
    width: 180,
    name: 'Brand Title',
  });
  addChildToFrame(nodes, frame, brand);

  const navCta = createRectangleNode({
    x: 1236,
    y: 18,
    width: 132,
    height: 40,
    color: '#0F172A',
    cornerRadius: 8,
    name: 'Header CTA',
  });
  addChildToFrame(nodes, frame, navCta);

  const navCtaTxt = createTextNode({
    x: 1252,
    y: 28,
    text: 'Get Started',
    fontSize: 13,
    fontWeight: 600,
    color: '#FFFFFF',
    width: 100,
    name: 'Header CTA Text',
  });
  navCtaTxt.textAlign = 'center';
  addChildToFrame(nodes, frame, navCtaTxt);

  const headline = createTextNode({
    x: 72,
    y: 170,
    text: 'Precision telemetry for\nmodern engineering teams.',
    fontSize: 54,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#0F172A',
    width: 660,
    height: 150,
    name: 'Hero Headline',
  });
  headline.lineHeight = 1.12;
  addChildToFrame(nodes, frame, headline);

  const subcopy = createTextNode({
    x: 72,
    y: 342,
    text: 'Monitor distributed build pipelines, latency budgets, and deployment readiness from one unified console.',
    fontSize: 18,
    fontWeight: 400,
    color: '#475569',
    width: 540,
    height: 68,
    name: 'Hero Subtitle',
  });
  addChildToFrame(nodes, frame, subcopy);

  const primaryBtn = createRectangleNode({
    x: 72,
    y: 436,
    width: 168,
    height: 48,
    color: '#2563EB',
    cornerRadius: 10,
    name: 'Primary Action',
  });
  addChildToFrame(nodes, frame, primaryBtn);

  const primaryBtnText = createTextNode({
    x: 92,
    y: 449,
    text: 'Start Free Trial',
    fontSize: 15,
    fontWeight: 600,
    color: '#FFFFFF',
    width: 128,
    name: 'Primary Action Label',
  });
  primaryBtnText.textAlign = 'center';
  addChildToFrame(nodes, frame, primaryBtnText);

  const showcaseCard = createRectangleNode({
    x: 780,
    y: 148,
    width: 588,
    height: 410,
    color: '#F1F5F9',
    cornerRadius: 18,
    name: 'Product Showcase Panel',
  });
  addChildToFrame(nodes, frame, showcaseCard);

  const innerPanel = createRectangleNode({
    x: 816,
    y: 186,
    width: 516,
    height: 334,
    color: '#0F172A',
    cornerRadius: 12,
    name: 'Console Preview',
  });
  addChildToFrame(nodes, frame, innerPanel);

  for (let i = 0; i < 5; i++) {
    const heights = [120, 180, 145, 220, 190];
    const bar = createRectangleNode({
      x: 856 + i * 92,
      y: 480 - heights[i],
      width: 58,
      height: heights[i],
      color: i === 3 ? '#3B82F6' : '#334155',
      cornerRadius: 6,
      name: `Metric Bar ${i + 1}`,
    });
    addChildToFrame(nodes, frame, bar);
  }

  const page: Page = {
    id: generateId('pg'),
    name: 'Landing Page',
    rootIds: [frame.id],
    nodes,
  };
  return baseDoc(name, [page]);
}

function createDashboardDocument(name = 'Analytics Dashboard'): AtelierDocument {
  const nodes: Record<string, SceneNode> = {};
  const frame = createFrameNode({
    x: 80,
    y: 60,
    width: 1280,
    height: 800,
    name: 'Analytics Overview',
    backgroundColor: '#F8FAFC',
  });
  nodes[frame.id] = frame;

  const sidebar = createRectangleNode({
    x: 0,
    y: 0,
    width: 240,
    height: 800,
    color: '#0F172A',
    name: 'Sidebar Rail',
  });
  addChildToFrame(nodes, frame, sidebar);

  const title = createTextNode({
    x: 280,
    y: 36,
    text: 'Operations Overview',
    fontSize: 26,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#0F172A',
    width: 360,
    name: 'Dashboard Title',
  });
  addChildToFrame(nodes, frame, title);

  const kpis = [
    { label: 'Active Workspaces', val: '2,480' },
    { label: 'Median Render Time', val: '4.2 ms' },
    { label: 'Export Success', val: '99.8%' },
  ];
  kpis.forEach((k, idx) => {
    const cardX = 280 + idx * 320;
    const card = createRectangleNode({
      x: cardX,
      y: 100,
      width: 296,
      height: 124,
      color: '#FFFFFF',
      cornerRadius: 12,
      name: `KPI Card ${idx + 1}`,
    });
    addChildToFrame(nodes, frame, card);

    const lbl = createTextNode({
      x: cardX + 24,
      y: 124,
      text: k.label,
      fontSize: 13,
      fontWeight: 500,
      color: '#64748B',
      width: 220,
      name: `KPI Label ${idx + 1}`,
    });
    addChildToFrame(nodes, frame, lbl);

    const val = createTextNode({
      x: cardX + 24,
      y: 158,
      text: k.val,
      fontSize: 30,
      fontWeight: 700,
      fontFamily: 'Plus Jakarta Sans',
      color: '#0F172A',
      width: 220,
      name: `KPI Value ${idx + 1}`,
    });
    addChildToFrame(nodes, frame, val);
  });

  const chartPanel = createRectangleNode({
    x: 280,
    y: 256,
    width: 936,
    height: 480,
    color: '#FFFFFF',
    cornerRadius: 14,
    name: 'Chart Container',
  });
  addChildToFrame(nodes, frame, chartPanel);

  const page: Page = {
    id: generateId('pg'),
    name: 'Dashboard',
    rootIds: [frame.id],
    nodes,
  };
  return baseDoc(name, [page]);
}

function createPresentationDocument(name = 'Keynote Deck'): AtelierDocument {
  const nodes: Record<string, SceneNode> = {};
  const slide1 = createFrameNode({
    x: 60,
    y: 80,
    width: 960,
    height: 540,
    name: 'Slide 01 — Title',
    backgroundColor: '#0F172A',
  });
  nodes[slide1.id] = slide1;

  const badge = createPolygonNode({
    x: 72,
    y: 72,
    width: 48,
    height: 48,
    sides: 6,
    color: '#3B82F6',
    name: 'Geometric Emblem',
  });
  addChildToFrame(nodes, slide1, badge);

  const deckTitle = createTextNode({
    x: 72,
    y: 180,
    text: 'Quarterly Product\nArchitecture Review',
    fontSize: 48,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    width: 720,
    height: 140,
    name: 'Slide Title',
  });
  deckTitle.lineHeight = 1.15;
  addChildToFrame(nodes, slide1, deckTitle);

  const slide2 = createFrameNode({
    x: 1100,
    y: 80,
    width: 960,
    height: 540,
    name: 'Slide 02 — Core Pillars',
    backgroundColor: '#FFFFFF',
  });
  nodes[slide2.id] = slide2;

  const s2Title = createTextNode({
    x: 72,
    y: 64,
    text: 'Core Engineering Pillars',
    fontSize: 32,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#0F172A',
    width: 520,
    name: 'Slide 2 Heading',
  });
  addChildToFrame(nodes, slide2, s2Title);

  const page: Page = {
    id: generateId('pg'),
    name: 'Presentation',
    rootIds: [slide1.id, slide2.id],
    nodes,
  };
  const doc = baseDoc(name, [page]);
  doc.prototype.startFrameIdByPage[page.id] = slide1.id;
  return doc;
}

function createDesignSystemStarter(name = 'Design System Starter'): AtelierDocument {
  const tokens = defaultTokens();
  const nodes: Record<string, SceneNode> = {};
  const frame = createFrameNode({
    x: 80,
    y: 60,
    width: 1120,
    height: 760,
    name: 'Token & Component Sheet',
    backgroundColor: '#FFFFFF',
  });
  nodes[frame.id] = frame;

  const heading = createTextNode({
    x: 56,
    y: 48,
    text: 'Foundations & Color Tokens',
    fontSize: 28,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#0F172A',
    width: 480,
    name: 'Sheet Heading',
  });
  addChildToFrame(nodes, frame, heading);

  const colorTokens = tokens.filter((t) => t.category === 'color');
  colorTokens.forEach((tok, idx) => {
    const swatch = createRectangleNode({
      x: 56 + idx * 172,
      y: 120,
      width: 148,
      height: 110,
      color: tok.value as string,
      cornerRadius: 12,
      name: tok.name,
    });
    swatch.tokenBindings = { fillTokenId: tok.id };
    addChildToFrame(nodes, frame, swatch);

    const lbl = createTextNode({
      x: 56 + idx * 172,
      y: 242,
      text: tok.name,
      fontSize: 13,
      fontWeight: 600,
      color: '#0F172A',
      width: 148,
      name: `${tok.name} Label`,
    });
    addChildToFrame(nodes, frame, lbl);
  });

  const page: Page = {
    id: generateId('pg'),
    name: 'Foundations',
    rootIds: [frame.id],
    nodes,
  };
  return baseDoc(name, [page], tokens);
}

/**
 * Carefully crafted optional Interactive Demo Project demonstrating multi-screen prototyping,
 * reusable Components + linked Instances, Design Tokens, and Comments.
 */
export function createInteractiveDemoProject(): AtelierDocument {
  const tokens = defaultTokens();
  const nodes: Record<string, SceneNode> = {};

  const screen1 = createFrameNode({
    x: 80,
    y: 80,
    width: 390,
    height: 844,
    name: '01 · Welcome Screen',
    backgroundColor: '#0F172A',
  });
  screen1.cornerRadius = 32;
  nodes[screen1.id] = screen1;

  const orb = createEllipseNode({
    x: 115,
    y: 140,
    width: 160,
    height: 160,
    color: '#2563EB',
    name: 'Brand Emblem',
  });
  orb.tokenBindings = { fillTokenId: 'tok_brand' };
  addChildToFrame(nodes, screen1, orb);

  const s1Title = createTextNode({
    x: 36,
    y: 360,
    text: 'Design at the\nspeed of thought.',
    fontSize: 34,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    width: 318,
    height: 92,
    name: 'Welcome Headline',
  });
  s1Title.textAlign = 'center';
  s1Title.lineHeight = 1.18;
  addChildToFrame(nodes, screen1, s1Title);

  const s1Sub = createTextNode({
    x: 42,
    y: 472,
    text: 'Tap Continue below to test interactive prototyping between frames.',
    fontSize: 15,
    fontWeight: 400,
    color: '#94A3B8',
    width: 306,
    height: 54,
    name: 'Welcome Copy',
  });
  s1Sub.textAlign = 'center';
  addChildToFrame(nodes, screen1, s1Sub);

  // Build a real reusable Primary Button Component
  const btnId = generateId('cmp');
  const btnBgId = generateId('rect');
  const btnLblId = generateId('txt');
  const btnGrpId = generateId('grp');

  const btnBg = createRectangleNode({
    x: 0,
    y: 0,
    width: 310,
    height: 52,
    color: '#2563EB',
    cornerRadius: 12,
    name: 'Button Background',
  });
  btnBg.id = btnBgId;
  btnBg.parentId = btnGrpId;
  btnBg.tokenBindings = { fillTokenId: 'tok_brand', radiusTokenId: 'tok_radius_md' };

  const btnLbl = createTextNode({
    x: 20,
    y: 15,
    text: 'Continue to Workspace',
    fontSize: 15,
    fontWeight: 600,
    color: '#FFFFFF',
    width: 270,
    name: 'Button Text',
  });
  btnLbl.id = btnLblId;
  btnLbl.parentId = btnGrpId;
  btnLbl.textAlign = 'center';

  const btnComponent: ComponentDefinition = {
    id: btnId,
    name: 'Primary Button',
    category: 'Actions',
    rootNodeId: btnGrpId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    nodes: {
      [btnGrpId]: {
        id: btnGrpId,
        parentId: null,
        type: 'group',
        name: 'Primary Button',
        x: 0,
        y: 0,
        width: 310,
        height: 52,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [],
        effects: [],
        constraints: { horizontal: 'left', vertical: 'top' },
        children: [btnBgId, btnLblId],
      },
      [btnBgId]: btnBg,
      [btnLblId]: btnLbl,
    },
  };

  // Instantiate button inside Screen 1
  const inst1Id = generateId('inst');
  const inst1GrpId = generateId('grp');
  const inst1BgId = generateId('rect');
  const inst1LblId = generateId('txt');

  const inst1: InstanceNode = {
    id: inst1Id,
    parentId: screen1.id,
    type: 'instance',
    name: 'Primary Button',
    x: 40,
    y: 720,
    width: 310,
    height: 52,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [],
    strokes: [],
    effects: [],
    constraints: { horizontal: 'left', vertical: 'top' },
    componentId: btnId,
    children: [inst1GrpId],
  };
  nodes[inst1Id] = inst1;
  screen1.children.push(inst1Id);
  nodes[inst1GrpId] = {
    ...structuredClone(btnComponent.nodes[btnGrpId]),
    id: inst1GrpId,
    parentId: inst1Id,
    componentChildRefId: btnGrpId,
    children: [inst1BgId, inst1LblId],
  } as SceneNode;
  nodes[inst1BgId] = {
    ...structuredClone(btnBg),
    id: inst1BgId,
    parentId: inst1GrpId,
    componentChildRefId: btnBgId,
  };
  nodes[inst1LblId] = {
    ...structuredClone(btnLbl),
    id: inst1LblId,
    parentId: inst1GrpId,
    componentChildRefId: btnLblId,
  };

  // Screen 2
  const screen2 = createFrameNode({
    x: 560,
    y: 80,
    width: 390,
    height: 844,
    name: '02 · Dashboard Screen',
    backgroundColor: '#FFFFFF',
  });
  screen2.cornerRadius = 32;
  nodes[screen2.id] = screen2;

  const s2Header = createTextNode({
    x: 28,
    y: 64,
    text: 'Studio Projects',
    fontSize: 26,
    fontWeight: 700,
    fontFamily: 'Plus Jakarta Sans',
    color: '#0F172A',
    width: 240,
    name: 'Dashboard Heading',
  });
  addChildToFrame(nodes, screen2, s2Header);

  const card1 = createRectangleNode({
    x: 28,
    y: 124,
    width: 334,
    height: 150,
    color: '#F8FAFC',
    cornerRadius: 16,
    name: 'Feature Card',
  });
  card1.tokenBindings = { fillTokenId: 'tok_surface', radiusTokenId: 'tok_radius_md' };
  addChildToFrame(nodes, screen2, card1);

  const cardTitle = createTextNode({
    x: 48,
    y: 148,
    text: 'Vector Engine Active',
    fontSize: 17,
    fontWeight: 600,
    color: '#0F172A',
    width: 260,
    name: 'Card Title',
  });
  addChildToFrame(nodes, screen2, cardTitle);

  const cardBody = createTextNode({
    x: 48,
    y: 180,
    text: 'Edit any color token or component in the left panel to see live updates across screens.',
    fontSize: 13,
    fontWeight: 400,
    color: '#64748B',
    width: 286,
    height: 60,
    name: 'Card Body',
  });
  addChildToFrame(nodes, screen2, cardBody);

  // Back button on Screen 2
  const backBtn = createRectangleNode({
    x: 28,
    y: 720,
    width: 334,
    height: 48,
    color: '#0F172A',
    cornerRadius: 12,
    name: 'Back Button',
  });
  addChildToFrame(nodes, screen2, backBtn);

  const backLbl = createTextNode({
    x: 48,
    y: 733,
    text: 'Back to Welcome',
    fontSize: 14,
    fontWeight: 600,
    color: '#FFFFFF',
    width: 294,
    name: 'Back Button Label',
  });
  backLbl.textAlign = 'center';
  addChildToFrame(nodes, screen2, backLbl);

  const page: Page = {
    id: generateId('pg'),
    name: 'App Flow Demo',
    rootIds: [screen1.id, screen2.id],
    nodes,
  };

  const doc = baseDoc('Atelier Interactive Demo', [page], tokens);
  doc.components = { [btnId]: btnComponent };
  doc.prototype = {
    startFrameIdByPage: { [page.id]: screen1.id },
    connections: [
      {
        id: generateId('proto'),
        pageId: page.id,
        sourceNodeId: inst1Id,
        targetFrameId: screen2.id,
        trigger: 'click',
        transition: 'slide-left',
      },
      {
        id: generateId('proto'),
        pageId: page.id,
        sourceNodeId: backBtn.id,
        targetFrameId: screen1.id,
        trigger: 'click',
        transition: 'slide-right',
      },
    ],
  };
  doc.comments = [
    {
      id: generateId('cmt'),
      pageId: page.id,
      x: 410,
      y: 740,
      targetNodeId: inst1Id,
      author: 'Local Workspace',
      text: 'This CTA uses the Primary Button component and links directly to Screen 02 in Prototype mode.',
      createdAt: new Date().toISOString(),
      resolved: false,
      replies: [],
    },
  ];
  return doc;
}

export const PROJECT_TEMPLATES: ProjectTemplateMeta[] = [
  {
    id: 'blank',
    name: 'Blank Canvas',
    category: 'General',
    description: 'Start from an empty infinite vector canvas.',
    dimensionsLabel: 'Infinite',
    accentHex: '#64748B',
    createDocument: createBlankDocument,
  },
  {
    id: 'mobile-app',
    name: 'Mobile App Screen',
    category: 'Mobile',
    description: '390 × 844 mobile viewport with balance card and activity list.',
    dimensionsLabel: '390 × 844',
    accentHex: '#2563EB',
    createDocument: createMobileAppDocument,
  },
  {
    id: 'landing-page',
    name: 'Desktop Landing Page',
    category: 'Web',
    description: '1440 × 900 marketing hero with typography and metric showcase.',
    dimensionsLabel: '1440 × 900',
    accentHex: '#0F172A',
    createDocument: createLandingPageDocument,
  },
  {
    id: 'dashboard',
    name: 'Analytics Dashboard',
    category: 'SaaS',
    description: '1280 × 800 operations console with sidebar rail and KPI cards.',
    dimensionsLabel: '1280 × 800',
    accentHex: '#059669',
    createDocument: createDashboardDocument,
  },
  {
    id: 'presentation',
    name: 'Presentation Deck',
    category: 'Slides',
    description: 'Multi-frame 16:9 presentation slides ready for prototyping.',
    dimensionsLabel: '1920 × 1080',
    accentHex: '#7C3AED',
    createDocument: createPresentationDocument,
  },
  {
    id: 'design-system',
    name: 'Design System Starter',
    category: 'Systems',
    description: 'Color swatches and typography scales bound to live design tokens.',
    dimensionsLabel: '1120 × 760',
    accentHex: '#D97706',
    createDocument: createDesignSystemStarter,
  },
];
