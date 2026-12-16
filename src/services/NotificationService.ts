import { Linking, Alert, Platform } from 'react-native';
import { formatMoney } from '../utils/amount';
import { whatsappNumber } from '../utils/phone';
import { PLAY_STORE_URL } from './UpdateService';

interface PaymentNotificationData {
  payerName: string;
  amount: number;
  eventName: string;
  recipientPhone: string;
  receiptImage?: string;
  /** Traductor del idioma elegido */
  t: (key: string) => string;
}

class NotificationService {
  
  // Generar enlace de imagen dinámica para el comprobante
  private generateReceiptImageUrl(data: PaymentNotificationData): string {
    // Usar un servicio como placeholder.com o crear una imagen dinámica
    const params = new URLSearchParams({
      text: `Pago Recibido\nDe: ${data.payerName}\nMonto: $${data.amount}\nEvento: ${data.eventName}`,
      bg: '4CAF50',
      color: 'white',
      size: '400x300'
    });
    return `https://via.placeholder.com/400x300/4CAF50/FFFFFF?text=SplitSmart%0APago+Recibido%0A$${data.amount}`;
  }
  
  // Abrir WhatsApp directamente (Opción 1)
  private openWhatsApp(phone: string, message: string) {
    const cleanPhone = whatsappNumber(phone);
    const url = `whatsapp://send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
    const webUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    
    if (Platform.OS === 'web') {
      Linking.openURL(webUrl);
      return;
    }

    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(url);
        } else {
          return Linking.openURL(webUrl);
        }
      })
      .catch((err) => console.error('Error opening WhatsApp:', err));
  }

  // Notificar pago recibido (liquidación) - Abre WhatsApp directamente
  async notifyPaymentReceived(data: PaymentNotificationData) {
    try {
      const { t } = data;
      if (!data.recipientPhone) {
        Alert.alert(
          t('notification.notSentTitle'),
          t('notification.noPhone'),
          [{ text: t('ok'), style: "default" }]
        );
        console.log('No phone number provided for payment notification');
        return;
      }

      // Construir mensaje con el nuevo diseño
      let whatsappMessage = `💰 *SplitSmart - ${t('notification.paymentTitle')}:* 💰\n🎊 *${t('notification.event')}:* ${data.eventName}\n━━━━━━━\n💵 *${t('notification.amount')}:* $${formatMoney(data.amount)}\n💸 *${t('notification.from')}:* ${data.payerName}`;

      // Agregar línea de comprobante solo si existe
      if (data.receiptImage) {
        whatsappMessage += `\n🧾 *${t('notification.receipt')}:* ${t('notification.receiptSent')}`;
      }

      whatsappMessage += `\n━━━━━━━\n\n*${t('eventDetail.shareSignature')}*\n_${t('eventDetail.shareDownload')}_\n${PLAY_STORE_URL}`;

      // Abrir WhatsApp directamente (Opción 1)
      this.openWhatsApp(data.recipientPhone, whatsappMessage);
      
      console.log(`✅ WhatsApp payment notification sent to ${data.recipientPhone}`);
    } catch (error) {
      console.error('Error sending payment notification:', error);
    }
  }
}

export const notificationService = new NotificationService();