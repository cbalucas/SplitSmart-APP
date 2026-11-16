import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ImageProps, View } from 'react-native';
import { ReceiptStorageService } from '../services/ReceiptStorageService';

interface Props extends Omit<ImageProps, 'source'> {
  /** Valor de receipt_image: URI local, URL http(s) o referencia "storage:..." de la nube. */
  uri?: string | null;
}

/**
 * Imagen de comprobante. Si el valor es una referencia de nube, pide una URL firmada
 * a Supabase Storage (descarga a demanda); si es un archivo local, lo muestra directo.
 */
export default function ReceiptImage({ uri, style, ...rest }: Props) {
  const [resolved, setResolved] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    ReceiptStorageService.resolveDisplayUri(uri).then(u => {
      if (!alive) return;
      setResolved(u);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [uri]);

  if (!resolved) {
    return (
      <View style={[style as any, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(128,128,128,0.15)' }]}>
        {loading ? <ActivityIndicator size="small" /> : null}
      </View>
    );
  }
  return <Image {...rest} style={style} source={{ uri: resolved }} />;
}
