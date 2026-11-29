import { WeatherData } from '../../types';
import { INDIAN_STATES } from '../../data/regions';

export class WeatherService {
  public async getDistrictWeather(stateName: string, districtName: string): Promise<WeatherData | null> {
    // Find district coordinates
    const state = INDIAN_STATES.find((s) => s.name === stateName);
    const district = state?.districts.find((d) => d.name === districtName) || state?.districts[0];

    const lat = district?.lat || 16.3067;
    const lon = district?.lon || 80.4365;

    try {
      // Query real configured backend weather proxy first, fallback to direct Open-Meteo API
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      let response: Response | null = null;
      try {
        response = await fetch(`/api/weather?lat=${lat}&lon=${lon}`, { signal: controller.signal });
        if (!response.ok) response = null;
      } catch {
        response = null;
      }

      if (!response) {
        response = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FKolkata`,
          { signal: controller.signal }
        );
      }

      clearTimeout(timeoutId);

      if (!response || !response.ok) {
        return null;
      }

      const data = await response.json();
      if (data.available === false || !data.current) {
        return null;
      }
      const current = data.current;
      const daily = data.daily;

      const weatherCondition = this.decodeWeatherCode(current.weather_code);

      // Generate region & weather-specific agricultural advisory
      const advice = this.generateAgriAdvice(current.temperature_2m, current.precipitation, current.relative_humidity_2m);

      const forecastList = (daily?.time || []).slice(0, 3).map((date: string, i: number) => ({
        day: new Date(date).toLocaleDateString('en-IN', { weekday: 'short' }),
        tempMax: Math.round(daily.temperature_2m_max[i]),
        tempMin: Math.round(daily.temperature_2m_min[i]),
        rainProb: daily.precipitation_probability_max[i] || 0,
        condition: this.decodeWeatherCode(daily.weather_code[i])
      }));

      return {
        district: districtName,
        state: stateName,
        temperature: Math.round(current.temperature_2m),
        humidity: Math.round(current.relative_humidity_2m),
        condition: weatherCondition,
        conditionCode: current.weather_code,
        windSpeed: Math.round(current.wind_speed_10m),
        precipitation: current.precipitation || 0,
        forecast: forecastList,
        agriculturalAdvice: advice,
        retrievalTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        source: 'Open-Meteo Live Agro-Meteorological Feed'
      };
    } catch (err) {
      console.warn('[WeatherService] Live weather unavailable:', err);
      return null;
    }
  }

  private decodeWeatherCode(code: number): string {
    if (code === 0) return 'Clear Skies';
    if (code <= 3) return 'Partly Cloudy';
    if (code <= 48) return 'Foggy / Dew';
    if (code <= 65) return 'Rain Showers';
    if (code <= 82) return 'Heavy Rainfall';
    if (code <= 99) return 'Thunderstorms';
    return 'Moderate Conditions';
  }

  private generateAgriAdvice(temp: number, rain: number, humidity: number): { en: string; te: string; hi: string } {
    if (rain > 5) {
      return {
        en: 'Heavy rain expected. Postpone all chemical spraying. Clear drainage channels to prevent water stagnation.',
        te: 'వర్షం పడే అవకాశం ఉంది. మందుల పిచికారీని వాయిదా వేయండి. పొలంలో నీరు నిల్వ ఉండకుండా మురుగు కాలువలు తెరవండి.',
        hi: 'वर्षा की संभावना है। कीटनाशक छिड़काव स्थगित करें। खेत में पानी जमा न होने दें।'
      };
    }

    if (humidity > 80) {
      return {
        en: 'High atmospheric humidity promotes fungal diseases (Blast/Blight). Monitor leaves closely.',
        te: 'వాతావరణంలో అధిక తేమ వల్ల అగ్గితెగులు మరియు ఆకుమచ్చ తెగుళ్ళు వ్యాపించే అవకాశం ఉంది. పంటను నిశితంగా గమనించండి.',
        hi: 'हवा में अधिक नमी से फफूंद जनित रोगों (झुलसा आदि) का खतरा बढ़ता है। फसल का नियमित निरीक्षण करें।'
      };
    }

    return {
      en: 'Favorable dry weather for intercultural operations and foliar nutrition.',
      te: 'సస్యరక్షణ మరియు పోషకాల పిచికారీకి అనుకూలమైన పొడి వాతావరణం.',
      hi: 'कीटनाशक व पोषक तत्वों के छिड़काव के लिए मौसम अनुकूल है।'
    };
  }
}

export const weatherService = new WeatherService();
