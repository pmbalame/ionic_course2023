import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { TranslateService } from '@ngx-translate/core';

/**
 * Lets the user take a photo or choose one from the gallery and shows it.
 * Emits a data URL ("data:image/jpeg;base64,...") on the phone, or the chosen File in the browser.
 *
 * (Before, the phone returned plain base64 without the "data:image/jpeg;base64," prefix,
 * so the preview could never be shown.)
 */
@Component({
  selector: 'app-image-picker',
  templateUrl: './image-picker.component.html',
  styleUrls: ['./image-picker.component.scss'],
})
export class ImagePickerComponent {
  @ViewChild('filePicker') filePickerRef?: ElementRef<HTMLInputElement>;
  @Output() imagePick = new EventEmitter<string | File>();
  @Input() showPreview = false;
  selectedImage: string | null = null;
  readonly native = Capacitor.isNativePlatform();

  constructor(private translate: TranslateService) {}

  async onPickImage() {
    if (!this.native) {
      this.filePickerRef?.nativeElement.click();
      return;
    }
    const t = (k: string) => this.translate.instant(k) as string;
    try {
      const photo = await Camera.getPhoto({
        source: CameraSource.Prompt,
        resultType: CameraResultType.DataUrl,
        quality: 70,
        width: 1280,
        correctOrientation: true,
        promptLabelHeader: t('picker.photoHeader'),
        promptLabelPhoto: t('picker.fromGallery'),
        promptLabelPicture: t('picker.takePhoto'),
        promptLabelCancel: t('common.cancel')
      });
      if (photo.dataUrl) {
        this.selectedImage = photo.dataUrl;
        this.imagePick.emit(photo.dataUrl);
      }
    } catch (error) {
      // the user cancelled, or refused the camera permission
      console.log('[ImagePicker]', error);
    }
  }

  onFileChosen(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.selectedImage = String(reader.result);
      this.imagePick.emit(file);
    };
    reader.readAsDataURL(file);
    input.value = ''; // allows choosing the same file again
  }
}
