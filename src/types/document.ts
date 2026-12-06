export type NodeType =
  | 'frame'
  | 'group'
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'polygon'
  | 'star'
  | 'path'
  | 'text'
  | 'image'
  | 'instance';

export interface FillStyle {
  id: string;
  type: 'solid' | 'linear-gradient' | 'radial-gradient';
  color: string;
  opacity: number;
  visible: boolean;
  gradientStops?: Array<{ offset: number; color: string }>;
  gradientAngle?: number;
  tokenId?: string;
}

export interface StrokeStyle {
  id: string;
  color: string;
  width: number;
  opacity: number;
  visible: boolean;
  align?: 'center' | 'inside' | 'outside';
  dashArray?: number[];
  lineCap?: 'butt' | 'round' | 'square';
  lineJoin?: 'miter' | 'round' | 'bevel';
  tokenId?: string;
}

export interface EffectStyle {
  id: string;
  type: 'drop-shadow' | 'inner-shadow' | 'layer-blur';
  color: string;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread?: number;
  visible: boolean;
  tokenId?: string;
}

export interface Constraints {
  horizontal: 'left' | 'right' | 'center' | 'scale' | 'left-right';
  vertical: 'top' | 'bottom' | 'center' | 'scale' | 'top-bottom';
}

export interface PathAnchor {
  x: number;
  y: number;
  cx1?: number;
  cy1?: number;
  cx2?: number;
  cy2?: number;
}

export interface TokenBindings {
  fillTokenId?: string;
  strokeTokenId?: string;
  radiusTokenId?: string;
  typographyTokenId?: string;
  shadowTokenId?: string;
}

export interface BaseSceneNode {
  id: string;
  parentId: string | null;
  type: NodeType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  fills: FillStyle[];
  strokes: StrokeStyle[];
  effects: EffectStyle[];
  constraints: Constraints;
  tokenBindings?: TokenBindings;
  /** Used by component instances to track which component child node this mirrors */
  componentChildRefId?: string;
  /** Fields explicitly overridden on a component instance */
  overriddenFields?: string[];
}

export interface FrameNode extends BaseSceneNode {
  type: 'frame';
  children: string[];
  clipContent: boolean;
  backgroundColor: string;
  cornerRadius: number;
  layoutMode?: 'none' | 'horizontal' | 'vertical';
  layoutGap?: number;
  layoutPadding?: number;
}

export interface GroupNode extends BaseSceneNode {
  type: 'group';
  children: string[];
}

export interface RectangleNode extends BaseSceneNode {
  type: 'rectangle';
  cornerRadius: number;
}

export interface EllipseNode extends BaseSceneNode {
  type: 'ellipse';
}

export interface LineNode extends BaseSceneNode {
  type: 'line';
  points: [ { x: number; y: number }, { x: number; y: number } ];
}

export interface ArrowNode extends BaseSceneNode {
  type: 'arrow';
  points: [ { x: number; y: number }, { x: number; y: number } ];
}

export interface PolygonNode extends BaseSceneNode {
  type: 'polygon';
  sides: number;
}

export interface StarNode extends BaseSceneNode {
  type: 'star';
  pointsCount: number;
  innerRadiusRatio: number;
}

export interface PathNode extends BaseSceneNode {
  type: 'path';
  anchors: PathAnchor[];
  closed: boolean;
}

export interface TextNode extends BaseSceneNode {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  textAlign: 'left' | 'center' | 'right';
  textDecoration: 'none' | 'underline' | 'line-through';
  autoResize: boolean;
}

export interface ImageNode extends BaseSceneNode {
  type: 'image';
  assetId: string;
  fitMode: 'cover' | 'contain' | 'fill';
  cornerRadius: number;
  crop?: { x: number; y: number; width: number; height: number };
}

export interface InstanceNode extends BaseSceneNode {
  type: 'instance';
  componentId: string;
  children: string[];
  cornerRadius?: number;
}

export type SceneNode =
  | FrameNode
  | GroupNode
  | RectangleNode
  | EllipseNode
  | LineNode
  | ArrowNode
  | PolygonNode
  | StarNode
  | PathNode
  | TextNode
  | ImageNode
  | InstanceNode;

export type TokenCategory = 'color' | 'typography' | 'spacing' | 'radius' | 'shadow';

export interface TypographyTokenValue {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
}

export interface ShadowTokenValue {
  color: string;
  offsetX: number;
  offsetY: number;
  blur: number;
}

export interface DesignToken {
  id: string;
  name: string;
  category: TokenCategory;
  value: string | number | TypographyTokenValue | ShadowTokenValue;
  description?: string;
}

export interface ComponentDefinition {
  id: string;
  name: string;
  category: string;
  description?: string;
  rootNodeId: string;
  nodes: Record<string, SceneNode>;
  createdAt: string;
  updatedAt: string;
}

export interface PrototypeConnection {
  id: string;
  pageId: string;
  sourceNodeId: string;
  targetFrameId: string;
  trigger: 'click';
  transition: 'instant' | 'dissolve' | 'slide-left' | 'slide-right';
  isOverlay?: boolean;
  isBack?: boolean;
}

export interface PrototypeConfig {
  startFrameIdByPage: Record<string, string>;
  connections: PrototypeConnection[];
}

export interface CommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface CommentThread {
  id: string;
  pageId: string;
  x: number;
  y: number;
  targetNodeId?: string;
  author: string;
  text: string;
  createdAt: string;
  resolved: boolean;
  replies: CommentReply[];
}

export interface AssetReference {
  id: string;
  name: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';
  width: number;
  height: number;
  size: number;
  createdAt: string;
}

export interface Page {
  id: string;
  name: string;
  rootIds: string[];
  nodes: Record<string, SceneNode>;
  backgroundColor?: string;
}

export interface ProjectFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface AtelierDocument {
  formatVersion: '1.0.0';
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  starred: boolean;
  trashedAt: string | null;
  folderId: string | null;
  workspaceCategory: 'projects' | 'drafts' | 'shared' | 'team';
  thumbnailSvg?: string;
  pages: Page[];
  activePageId: string;
  tokens: DesignToken[];
  components: Record<string, ComponentDefinition>;
  prototype: PrototypeConfig;
  comments: CommentThread[];
  assets: Record<string, AssetReference>;
}

export interface PortableDocumentPackage {
  format: 'atelier-studio-document';
  formatVersion: '1.0.0';
  exportedAt: string;
  document: AtelierDocument;
  embeddedAssets?: Record<string, { mimeType: string; dataUrl: string }>;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
  starred: boolean;
  trashedAt: string | null;
  folderId: string | null;
  workspaceCategory: 'projects' | 'drafts' | 'shared' | 'team';
  pageCount: number;
  nodeCount: number;
  thumbnailSvg?: string;
  storageMode: 'local' | 'cloud';
}
