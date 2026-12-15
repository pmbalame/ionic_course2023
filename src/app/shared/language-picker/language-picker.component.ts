import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';

export interface LanguageOption {
  code: string;
  name: string;
  flagClass: string;
}

interface LanguageGroup {
  letter: string;
  items: LanguageOption[];
}

@Component({
  selector: 'app-language-picker',
  templateUrl: './language-picker.component.html',
})
export class LanguagePickerComponent implements OnInit {
  @Input() languages: LanguageOption[] = [];
  @Input() currentCode: string = '';
  @Input() suggestedCodes: string[] = [];

  searchTerm: string = '';
  groupedLanguages: LanguageGroup[] = [];
  suggestedLanguages: LanguageOption[] = [];

  constructor(private modalCtrl: ModalController) {}

  ngOnInit() {
    this.suggestedLanguages = this.languages.filter(l => this.suggestedCodes.includes(l.code));
    this.groupLanguages(this.languages);
  }

  onSearchChange(event: any) {
    this.searchTerm = event.target.value?.toLowerCase() ?? '';
    const filtered = this.searchTerm
      ? this.languages.filter(l => l.name.toLowerCase().includes(this.searchTerm))
      : this.languages;
    this.groupLanguages(filtered);
  }

  private groupLanguages(list: LanguageOption[]) {
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name));
    const map = new Map<string, LanguageOption[]>();
    for (const lang of sorted) {
      const letter = lang.name.charAt(0).toUpperCase();
      if (!map.has(letter)) {
        map.set(letter, []);
      }
      map.get(letter)!.push(lang);
    }
    this.groupedLanguages = Array.from(map.entries()).map(([letter, items]) => ({ letter, items }));
  }

  selectLanguage(lang: LanguageOption) {
    this.modalCtrl.dismiss(lang, 'select');
  }

  dismiss() {
    this.modalCtrl.dismiss(null, 'cancel');
  }
}