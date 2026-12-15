import { Component, Input } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { AdminService, AdminSessionUser } from '../../shared/admin/admin.service';

@Component({
  selector: 'app-profile-modal',
  templateUrl: './profile-modal.component.html',
  styleUrls: ['./profile-modal.component.scss'],
})
export class ProfileModalComponent {
  /** Passed in by the admin page when the modal is opened. */
  @Input() user!: AdminSessionUser;

  /** Resized preview of a newly chosen picture (not saved yet). */
  newPhoto = '';
  saving = false;
  message = '';
  messageIsError = false;

  constructor(private modalCtrl: ModalController, private adminService: AdminService) {}

  /** The picture to show: the new preview first, then the saved one. */
  get photo(): string {
    return this.newPhoto || (this.user && this.user.photoUrl) || '';
  }

  get initial(): string {
    return ((this.user && this.user.name) || '?').trim().charAt(0).toUpperCase();
  }

  async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = ''; // lets the user pick the same file again later
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.show('Escolha um ficheiro de imagem.', true);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.show('A imagem é demasiado grande (máximo 10 MB).', true);
      return;
    }
    try {
      this.newPhoto = await this.readAndResize(file, 256);
      this.message = '';
    } catch (e) {
      this.show('Não foi possível ler a imagem.', true);
    }
  }

  savePhoto() {
    if (!this.newPhoto || this.saving) {
      return;
    }
    this.saving = true;
    this.adminService.saveProfilePhoto$(this.user.uid, this.newPhoto).subscribe(ok => {
      this.saving = false;
      if (ok) {
        this.user = { ...this.user, photoUrl: this.newPhoto };
        this.newPhoto = '';
        this.adminService.refreshCurrentUser(); // updates the toolbar button too
        this.show('Fotografia guardada.', false);
      } else {
        this.show('Não foi possível guardar a fotografia. Tente novamente.', true);
      }
    });
  }

  /** "Atualizar perfil": close and let the admin page open the full profile. */
  updateProfile() {
    this.modalCtrl.dismiss(null, 'update');
  }

  close() {
    this.modalCtrl.dismiss(null, 'cancel');
  }

  private show(text: string, isError: boolean) {
    this.message = text;
    this.messageIsError = isError;
  }

  /** Crops to a centred square and shrinks to size x size (small JPEG, ~20 KB). */
  private readAndResize(file: File, size: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('invalid image'));
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('canvas not available'));
            return;
          }
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  }
}