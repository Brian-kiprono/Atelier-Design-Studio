import type {
  DesignToken,
  SceneNode,
  ShadowTokenValue,
  TypographyTokenValue,
} from '@/src/types/document';

export interface ResolvedNodeStyles {
  fills: SceneNode['fills'];
  strokes: SceneNode['strokes'];
  effects: SceneNode['effects'];
  cornerRadius: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
}

/**
 * Resolves live design tokens bound to a node so global token updates reflect everywhere immediately.
 */
export function resolveNodeStyles(
  node: SceneNode,
  tokens: DesignToken[],
): ResolvedNodeStyles {
  const tokenMap = new Map<string, DesignToken>();
  for (const token of tokens) {
    tokenMap.set(token.id, token);
  }

  let fills = node.fills;
  let strokes = node.strokes;
  let effects = node.effects;
  let cornerRadius = 'cornerRadius' in node && typeof node.cornerRadius === 'number' ? node.cornerRadius : 0;

  if (node.tokenBindings?.fillTokenId) {
    const token = tokenMap.get(node.tokenBindings.fillTokenId);
    if (token && token.category === 'color' && typeof token.value === 'string') {
      if (fills.length > 0) {
        fills = fills.map((f, idx) => (idx === 0 ? { ...f, color: token.value as string } : f));
      } else {
        fills = [
          {
            id: `tok_fill_${node.id}`,
            type: 'solid',
            color: token.value,
            opacity: 1,
            visible: true,
            tokenId: token.id,
          },
        ];
      }
    }
  }

  if (node.tokenBindings?.strokeTokenId) {
    const token = tokenMap.get(node.tokenBindings.strokeTokenId);
    if (token && token.category === 'color' && typeof token.value === 'string') {
      if (strokes.length > 0) {
        strokes = strokes.map((s, idx) => (idx === 0 ? { ...s, color: token.value as string } : s));
      } else {
        strokes = [
          {
            id: `tok_stk_${node.id}`,
            color: token.value,
            width: 1.5,
            opacity: 1,
            visible: true,
            tokenId: token.id,
          },
        ];
      }
    }
  }

  if (node.tokenBindings?.radiusTokenId) {
    const token = tokenMap.get(node.tokenBindings.radiusTokenId);
    if (token && token.category === 'radius' && typeof token.value === 'number') {
      cornerRadius = token.value;
    }
  }

  if (node.tokenBindings?.shadowTokenId) {
    const token = tokenMap.get(node.tokenBindings.shadowTokenId);
    if (token && token.category === 'shadow' && typeof token.value === 'object') {
      const sv = token.value as ShadowTokenValue;
      effects = [
        {
          id: `tok_fx_${node.id}`,
          type: 'drop-shadow',
          color: sv.color,
          offsetX: sv.offsetX,
          offsetY: sv.offsetY,
          blur: sv.blur,
          visible: true,
          tokenId: token.id,
        },
      ];
    }
  }

  if (node.type === 'text') {
    let fontFamily = node.fontFamily;
    let fontSize = node.fontSize;
    let fontWeight = node.fontWeight;
    let lineHeight = node.lineHeight;
    let letterSpacing = node.letterSpacing;

    if (node.tokenBindings?.typographyTokenId) {
      const token = tokenMap.get(node.tokenBindings.typographyTokenId);
      if (token && token.category === 'typography' && typeof token.value === 'object') {
        const tv = token.value as TypographyTokenValue;
        fontFamily = tv.fontFamily;
        fontSize = tv.fontSize;
        fontWeight = tv.fontWeight;
        lineHeight = tv.lineHeight;
        letterSpacing = tv.letterSpacing;
      }
    }

    return {
      fills,
      strokes,
      effects,
      cornerRadius,
      fontFamily,
      fontSize,
      fontWeight,
      lineHeight,
      letterSpacing,
    };
  }

  return {
    fills,
    strokes,
    effects,
    cornerRadius,
  };
}
