export async function fetchSnapshot() {
  const response = await fetch("http://127.0.0.1:5050/api/snapshot");

  if (!response.ok) {
    throw new Error("Failed to fetch snapshot");
  }

  return response.json();
}

export async function postAction(route) {
  const response = await fetch(
    `http://127.0.0.1:5050/api/${route}`,
    {
      method: "POST",
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to POST ${route}`);
  }

  return response.json();
}