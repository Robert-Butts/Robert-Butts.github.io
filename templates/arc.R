# Arc Diagram
# Question: Which faculty members write papers together?
# Put this script and arc.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.
# Also needs: tidygraph, ggraph. Run install.packages(c("tidygraph", "ggraph")) once.

library(tidyverse)
library(tidygraph)
library(ggraph)

# ---- Gallery look: dark background, soft gray text ----
font <- "IBM Plex Sans"   # use "sans" if IBM Plex Sans is not installed
ink  <- "#8B97A7"

theme_gallery <- function() {
  theme_minimal(base_size = 16, base_family = font) +
    theme(
      plot.background  = element_rect(fill = "#161B23", color = NA),
      panel.grid       = element_line(color = "#222A34"),
      panel.grid.minor = element_blank(),
      text             = element_text(color = ink),
      axis.text        = element_text(color = ink),
      legend.position  = "top",
      legend.title     = element_blank(),
      plot.margin      = margin(24, 28, 18, 18)
    )
}

pal <- c("1" = "#75AADB", "2" = "#7FD18C", "3" = "#B79CFF", "4" = "#F0B95A")

edges <- read_csv("arc.csv", show_col_types = FALSE)

# Same steps as the network diagram: total papers per person, and clusters of
# people who mostly write with each other
set.seed(7)   # the cluster search can start in different places; this keeps it the same each run
g <- as_tbl_graph(edges, directed = FALSE) |>
  activate(nodes) |>
  mutate(total_papers = centrality_degree(weights = papers),
         cluster = as.character(group_louvain(weights = papers))) |>
  # The order along the line is a choice. Putting each cluster side by side keeps most arcs short
  arrange(cluster, desc(total_papers)) |>
  activate(edges) |>
  # An arc inside one cluster takes that cluster's color; an arc between clusters stays gray
  mutate(same = .N()$cluster[from] == .N()$cluster[to],
         group = if_else(same, .N()$cluster[from], NA_character_))

p <- ggraph(g, layout = "linear") +
  geom_edge_arc(aes(edge_width = papers, edge_colour = group), fold = TRUE, alpha = 0.75) +
  geom_node_point(aes(size = total_papers, color = cluster)) +
  geom_node_text(aes(label = name), angle = 90, hjust = 1, nudge_y = -0.45,
                 color = "#E8EDF4", family = font, size = 4.4) +
  scale_edge_width(range = c(0.5, 3.5), guide = "none") +
  scale_edge_colour_manual(values = pal, na.value = "#5A6575", guide = "none") +
  scale_size_area(max_size = 9, guide = "none") +
  scale_color_manual(values = pal, guide = "none") +
  scale_y_continuous(expand = expansion(add = c(1.5, 0.3))) +
  labs(caption = "Arc width shows shared papers. Gray arcs link people in different groups. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(), axis.title = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("arc.png", p, width = 9, height = 6, dpi = 200)
p
