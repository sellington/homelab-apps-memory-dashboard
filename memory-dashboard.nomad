job "memory-dashboard" {
  datacenters = ["homelab"]
  type        = "service"

  group "memory-dashboard" {
    count = 1

    network {
      mode = "bridge"
      port "http" {
        to = 3000 
      }
    }

    task "memory-dashboard" {
      driver = "docker"

      config {
        image = "localhost:5001/memory-dashboard:latest"
        ports = ["http"]
        volumes = [
          "/opt/homelab/services/memory-dashboard/keys:/app/keys:ro"
        ]
      }

      service {
        name = "memory-dashboard"
        port = "http"
        tags = [
          "traefik.enable=true",
          "traefik.http.routers.memory-dashboard.rule=Host(`memory.lab.sellingtron.com`)",
          "traefik.http.routers.memory-dashboard.entrypoints=websecure",
          "traefik.http.routers.memory-dashboard.tls.certresolver=letsencrypt",
        ]
      }

      resources {
        cpu    = 200
        memory = 256
      }
    }
  }
}
