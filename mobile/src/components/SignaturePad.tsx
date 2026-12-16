import React, { useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { RotateCcw } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';

interface SignaturePadProps {
  onSignatureChange: (svgDataUri: string | undefined) => void;
}

/**
 * Khung chữ ký điện tử cảm ứng thuần SVG (tương thích cả Android & iOS không phụ thuộc WebView).
 */
export const SignaturePad: React.FC<SignaturePadProps> = ({ onSignatureChange }) => {
  const [paths, setPaths] = useState<string[]>([]);
  const currentPathRef = useRef<string>('');
  const [activePath, setActivePath] = useState<string>('');

  const emitDataUri = (allPaths: string[]) => {
    if (allPaths.length === 0) {
      onSignatureChange(undefined);
      return;
    }
    const pathTags = allPaths
      .map((d) => `<path d="${d}" stroke="#1E3A8A" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`)
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="150" viewBox="0 0 340 150">${pathTags}</svg>`;
    const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    onSignatureChange(uri);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const start = `M${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        currentPathRef.current = start;
        setActivePath(start);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const next = `${currentPathRef.current} L${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        currentPathRef.current = next;
        setActivePath(next);
      },
      onPanResponderRelease: () => {
        const finalized = currentPathRef.current;
        if (finalized) {
          setPaths((prev) => {
            const nextList = [...prev, finalized];
            emitDataUri(nextList);
            return nextList;
          });
        }
        currentPathRef.current = '';
        setActivePath('');
      },
    })
  ).current;

  const handleClear = () => {
    currentPathRef.current = '';
    setActivePath('');
    setPaths([]);
    onSignatureChange(undefined);
  };

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.label}>Chữ ký người nhận hàng:</Text>
        <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
          <RotateCcw size={13} color={COLORS.primary} />
          <Text style={styles.clearText}>Ký lại</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.canvasBox} {...panResponder.panHandlers}>
        <Svg width="100%" height={150}>
          {paths.map((d, idx) => (
            <Path
              key={idx}
              d={d}
              stroke="#1E3A8A"
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {activePath ? (
            <Path
              d={activePath}
              stroke="#1E3A8A"
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </Svg>
        {paths.length === 0 && !activePath && (
          <View style={styles.placeholderWrap} pointerEvents="none">
            <Text style={styles.placeholder}>Ký trực tiếp bằng ngón tay tại đây</Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  clearText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  canvasBox: {
    height: 150,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    position: 'relative',
  },
  placeholderWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholder: {
    fontSize: 12,
    color: COLORS.textLight,
  },
});
