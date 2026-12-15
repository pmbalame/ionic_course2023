import { Component, OnInit } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { forkJoin } from "rxjs";

interface WeatherInfo {
  temp: number;
  code: number;
  description: string;
  icon: string;
}

interface CurrencyRate {
  code: string;
  rate: number;
}

@Component({
  selector: "app-live-status-bar",
  templateUrl: "./live-status-bar.component.html",
  styleUrls: ["./live-status-bar.component.scss"]
})
export class LiveStatusBarComponent implements OnInit {

  isLoading = true;
  hasError = false;
  cityName = "Maputo";
  weather: WeatherInfo | null = null;
  rates: CurrencyRate[] = [];
  expanded = false;

  // Default coordinates: Maputo, Mozambique
  private lat = -25.9692;
  private lon = 32.5732;

  private weatherCodeMap: { [key: number]: { desc: string; icon: string } } = {
    0: { desc: "Clear sky", icon: "sunny-outline" },
    1: { desc: "Mainly clear", icon: "sunny-outline" },
    2: { desc: "Partly cloudy", icon: "partly-sunny-outline" },
    3: { desc: "Overcast", icon: "cloudy-outline" },
    45: { desc: "Fog", icon: "cloud-outline" },
    48: { desc: "Fog", icon: "cloud-outline" },
    51: { desc: "Light drizzle", icon: "rainy-outline" },
    53: { desc: "Drizzle", icon: "rainy-outline" },
    55: { desc: "Heavy drizzle", icon: "rainy-outline" },
    61: { desc: "Light rain", icon: "rainy-outline" },
    63: { desc: "Rain", icon: "rainy-outline" },
    65: { desc: "Heavy rain", icon: "thunderstorm-outline" },
    71: { desc: "Light snow", icon: "snow-outline" },
    80: { desc: "Rain showers", icon: "rainy-outline" },
    95: { desc: "Thunderstorm", icon: "thunderstorm-outline" }
  };

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.detectLocationAndLoad();
  }

  detectLocationAndLoad() {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          this.lat = position.coords.latitude;
          this.lon = position.coords.longitude;
          this.reverseGeocode();
          this.loadData();
        },
        () => {
          // Permission denied or unavailable — fall back to Maputo
          this.loadData();
        },
        { timeout: 5000 }
      );
    } else {
      this.loadData();
    }
  }

  reverseGeocode() {
    this.http.get<any>(
      `https://geocoding-api.open-meteo.com/v1/reverse?latitude=${this.lat}&longitude=${this.lon}&language=en`
    ).subscribe(
      (res) => {
        if (res && res.results && res.results.length > 0) {
          this.cityName = res.results[0].name;
        }
      },
      () => { /* keep default city name */ }
    );
  }

  loadData() {
    this.isLoading = true;
    this.hasError = false;

    const weather$ = this.http.get<any>(
      `https://api.open-meteo.com/v1/forecast?latitude=${this.lat}&longitude=${this.lon}&current=temperature_2m,weather_code`
    );

    const rates$ = this.http.get<any>(
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json"
    );

    forkJoin({ weather: weather$, rates: rates$ }).subscribe(
      (result) => {
        const code = result.weather.current.weather_code;
        const info = this.weatherCodeMap[code] || { desc: "Clear", icon: "partly-sunny-outline" };
        this.weather = {
          temp: Math.round(result.weather.current.temperature_2m),
          code,
          description: info.desc,
          icon: info.icon
        };

        const usdRates = result.rates.usd;
        this.rates = [
          { code: "MZN", rate: usdRates.mzn },
          { code: "EUR", rate: usdRates.eur },
          { code: "ZAR", rate: usdRates.zar },
          { code: "GBP", rate: usdRates.gbp }
        ].filter(r => r.rate);

        this.isLoading = false;
      },
      () => {
        this.isLoading = false;
        this.hasError = true;
      }
    );
  }

  toggleExpand() {
    this.expanded = !this.expanded;
  }

  refresh(event?: Event) {
    if (event) event.stopPropagation();
    this.loadData();
  }
}
