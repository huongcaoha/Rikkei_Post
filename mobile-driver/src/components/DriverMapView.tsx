import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import type * as LeafletNamespace from 'leaflet';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import {
  buildDriverMapStaticHtml,
  buildMapStatePayload,
  HotspotMapCircle,
  MapPoint,
  MapStatePayload,
  serializeMapUpdateScript,
  WaitingOrderMapMarker,
} from '../services/driverAppHelpers';
import { COLORS, RADIUS } from '../theme/tokens';

export type { HotspotMapCircle, MapPoint };
export type LeafletLatLngTuple = LeafletNamespace.LatLngTuple;

interface NativeWebViewHandle {
  injectJavaScript: (script: string) => void;
}

const NativeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & React.RefAttributes<NativeWebViewHandle>
>;

export interface DriverMapViewProps {
  driverLocation?: MapPoint | null;
  pickupLocation?: MapPoint | null;
  dropoffLocation?: MapPoint | null;
  /** Polyline coordinates from OSRM/Go Dispatch ([lng, lat] GeoJSON order by default) */
  polyline?: [number, number][];
  polylineOrder?: 'lnglat' | 'latlng';
  waitingOrders?: WaitingOrderMapMarker[];
  hotspots?: HotspotMapCircle[];
  height?: number;
  onRecenterPress?: () => void;
  onSelectWaitingOrder?: (orderId: number) => void;
}

export const DriverMapView: React.FC<DriverMapViewProps> = ({
  driverLocation,
  pickupLocation,
  dropoffLocation,
  polyline,
  polylineOrder = 'lnglat',
  waitingOrders,
  hotspots,
  height = 280,
  onRecenterPress,
  onSelectWaitingOrder,
}) => {
  const staticHtml = useMemo(() => buildDriverMapStaticHtml(), []);
  const [mapReady, setMapReady] = useState(false);

  const webViewRef = useRef<NativeWebViewHandle | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const mapReadyRef = useRef(false);

  const currentPayload = useMemo(
    () =>
      buildMapStatePayload({
        driverLocation,
        pickupLocation,
        dropoffLocation,
        polyline,
        polylineOrder,
        waitingOrders,
        hotspots,
      }),
    [driverLocation, pickupLocation, dropoffLocation, polyline, polylineOrder, waitingOrders, hotspots]
  );

  const pendingStateRef = useRef<MapStatePayload>(currentPayload);
  pendingStateRef.current = currentPayload;

  const pushStateToMap = useCallback((payload: MapStatePayload) => {
    if (!mapReadyRef.current) return;
    if (Platform.OS === 'web') {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'MAP_STATE_UPDATE', payload },
        '*'
      );
    } else {
      webViewRef.current?.injectJavaScript(serializeMapUpdateScript(payload));
    }
  }, []);

  useEffect(() => {
    pushStateToMap(currentPayload);
  }, [currentPayload, pushStateToMap]);

  const onRecenterPressRef = useRef(onRecenterPress);
  onRecenterPressRef.current = onRecenterPress;
  const onSelectWaitingOrderRef = useRef(onSelectWaitingOrder);
  onSelectWaitingOrderRef.current = onSelectWaitingOrder;

  const handleNativeMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const parsed = JSON.parse(event.nativeEvent.data);
        if (parsed?.type === 'MAP_READY') {
          mapReadyRef.current = true;
          setMapReady(true);
          webViewRef.current?.injectJavaScript(
            serializeMapUpdateScript(pendingStateRef.current)
          );
        } else if (parsed?.type === 'REQUEST_RECENTER') {
          onRecenterPressRef.current?.();
        } else if (parsed?.type === 'SELECT_WAITING_ORDER' && Number(parsed?.orderId) > 0) {
          onSelectWaitingOrderRef.current?.(Number(parsed.orderId));
        }
      } catch {
        // Ignore malformed WebView message
      }
    },
    []
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onWindowMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      let msg = event.data;
      if (typeof msg === 'string') {
        try {
          msg = JSON.parse(msg);
        } catch {
          return;
        }
      }
      if (msg?.type === 'MAP_READY') {
        mapReadyRef.current = true;
        setMapReady(true);
        iframeRef.current?.contentWindow?.postMessage(
          { type: 'MAP_STATE_UPDATE', payload: pendingStateRef.current },
          '*'
        );
      } else if (msg?.type === 'REQUEST_RECENTER') {
        onRecenterPressRef.current?.();
      } else if (msg?.type === 'SELECT_WAITING_ORDER' && Number(msg?.orderId) > 0) {
        onSelectWaitingOrderRef.current?.(Number(msg.orderId));
      }
    };
    window.addEventListener('message', onWindowMessage);
    return () => window.removeEventListener('message', onWindowMessage);
  }, []);

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.container, { height }]}>
        <iframe
          ref={iframeRef}
          srcDoc={staticHtml}
          title="Rikkei Post Driver Map"
          style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        />
        {!mapReady && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator size="small" color={COLORS.secondary} />
            <Text style={styles.loadingText}>Đang tải bản đồ đường phố...</Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, { height }]}>
      <NativeWebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: staticHtml, baseUrl: 'https://rikkeipost.vn' }}
        style={styles.webview}
        androidLayerType="hardware"
        mixedContentMode="always"
        nestedScrollEnabled
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        onMessage={handleNativeMessage}
      />
      {!mapReady && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={COLORS.secondary} />
          <Text style={styles.loadingText}>Đang tải bản đồ đường phố...</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(248, 250, 252, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '700',
  },
});
