// Client-side helper service proxying requests to secure backend API routes
export async function generateStartupOverview(name: string, summary: string, pitch: string) {
  try {
    const response = await fetch('/api/gemini/generate-overview', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, summary, pitch }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to generate overview');
    }

    const data = await response.json();
    return data.overview;
  } catch (error) {
    console.error('Error generating startup overview:', error);
    throw error;
  }
}

export async function enrichStartupData(name: string, website: string, pitch: string) {
  try {
    const response = await fetch('/api/gemini/enrich-startup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, website, pitch }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to enrich startup');
    }

    return await response.json();
  } catch (error) {
    console.error('Error enriching startup data:', error);
    throw error;
  }
}
