import { Component, EventEmitter, Output, OnInit } from '@angular/core';
import { GeonamesService, GeoPlace } from '../../geonames/geonames.service';

export interface LocationSelection {
  country?: GeoPlace;
  province?: GeoPlace;
  district?: GeoPlace;
  village?: GeoPlace;
}

@Component({
  selector: 'app-location-cascade-picker',
  templateUrl: './location-cascade-picker.component.html',
  styleUrls: ['./location-cascade-picker.component.scss']
})
export class LocationCascadePickerComponent implements OnInit {
  @Output() locationChange = new EventEmitter<LocationSelection>();

  countries: GeoPlace[] = [];
  provinces: GeoPlace[] = [];
  districts: GeoPlace[] = [];
  villages: GeoPlace[] = [];
  searchResults: GeoPlace[] = [];
  searchQuery = '';
  selectedFromSearch: GeoPlace | null = null;

  selectedCountry?: GeoPlace;
  selectedProvince?: GeoPlace;
  selectedDistrict?: GeoPlace;
  selectedVillage?: GeoPlace;

  isLoadingCountries = true;
  isLoadingProvinces = false;
  isLoadingDistricts = false;
  isLoadingVillages = false;
  isSearching = false;





  constructor(private geo: GeonamesService) {}

  ngOnInit() {
    this.geo.getCountries().subscribe((list: GeoPlace[]) => {
      this.countries = list;
      this.isLoadingCountries = false;
    });
  }

  onCountryChange(geonameId: number) {
    this.selectedCountry = this.countries.find(c => c.geonameId === +geonameId);
    this.provinces = []; this.districts = []; this.villages = [];
    this.selectedProvince = this.selectedDistrict = this.selectedVillage = undefined;
    if (!this.selectedCountry) { return; }

    this.isLoadingProvinces = true;
    this.geo.getChildren(this.selectedCountry.geonameId).subscribe((list: GeoPlace[]) => {
      this.provinces = list;
      this.isLoadingProvinces = false;
      this.emit();
    });
  }

  onProvinceChange(geonameId: number) {
    this.selectedProvince = this.provinces.find(p => p.geonameId === +geonameId);
    this.districts = []; this.villages = [];
    this.selectedDistrict = this.selectedVillage = undefined;
    if (!this.selectedProvince) { return; }

    this.isLoadingDistricts = true;
    this.geo.getChildren(this.selectedProvince.geonameId).subscribe((list: GeoPlace[]) => {
      this.districts = list;
      this.isLoadingDistricts = false;
      this.emit();
    });
  }

  onDistrictChange(geonameId: number) {
    this.selectedDistrict = this.districts.find(d => d.geonameId === +geonameId);
    this.villages = [];
    this.selectedVillage = undefined;
    if (!this.selectedDistrict) { return; }

    this.isLoadingVillages = true;
    this.geo.getChildren(this.selectedDistrict.geonameId).subscribe((list: GeoPlace[]) => {
      this.villages = list;
      this.isLoadingVillages = false;
      this.emit();
    });
  }

  onVillageChange(geonameId: number) {
    this.selectedVillage = this.villages.find(v => v.geonameId === +geonameId);
    this.emit();
  }

  private emit() {
    this.locationChange.emit({
      country: this.selectedCountry,
      province: this.selectedProvince,
      district: this.selectedDistrict,
      village: this.selectedVillage
    });
  }
onSearchInput(query: string | null | undefined) {
  this.searchQuery = query || '';
  if (this.searchQuery.length < 3) {
    this.searchResults = [];
    return;
  }
  this.isSearching = true;
  this.geo.searchPlaces(this.searchQuery, this.selectedCountry?.countryCode).subscribe((list: GeoPlace[]) => {
    this.searchResults = list;
    this.isSearching = false;
  });
}

selectSearchResult(place: GeoPlace) {
  this.selectedFromSearch = place;
  this.selectedVillage = place;
  this.searchQuery = '';
  this.searchResults = [];
  this.emit();
}

clearSearchSelection() {
  this.selectedFromSearch = null;
  this.selectedVillage = undefined;
  this.emit();
}
}
